#!/usr/bin/env python3
"""Idempotently provision proxied wildcard DNS records for Desk Workers."""
from __future__ import annotations

import json
import sys
import urllib.error
import urllib.parse
import urllib.request
from pathlib import Path


ROOT = Path(__file__).resolve().parents[1]
API = "https://api.cloudflare.com/client/v4"
WILDCARDS = {
    "production": ["*.desk.rekov.co"],
    "test": ["*.test.desk.rekov.co"],
}


def read_env(path: Path) -> dict[str, str]:
    values: dict[str, str] = {}
    for line in path.read_text().splitlines():
        item = line.strip()
        if not item or item.startswith("#") or "=" not in item:
            continue
        key, value = item.split("=", 1)
        values[key.strip()] = value.strip().strip('"').strip("'")
    return values


def request(token: str, method: str, path: str, body: dict | None = None) -> dict:
    data = json.dumps(body).encode() if body is not None else None
    req = urllib.request.Request(
        f"{API}{path}",
        data=data,
        method=method,
        headers={
            "Authorization": f"Bearer {token}",
            "Content-Type": "application/json",
        },
    )
    try:
        with urllib.request.urlopen(req, timeout=30) as response:
            payload = json.load(response)
    except urllib.error.HTTPError as error:
        try:
            payload = json.loads(error.read())
        except Exception:
            payload = {}
        reasons = "; ".join(
            f"{entry.get('code', 'error')}: {entry.get('message', 'unknown error')}"
            for entry in payload.get("errors", [])
        ) or f"HTTP {error.code}"
        if error.code in (401, 403):
            raise RuntimeError(
                f"Cloudflare rechazó DNS API ({reasons}). El token necesita Zone / DNS / Edit para rekov.co."
            ) from None
        raise RuntimeError(f"Cloudflare DNS API: {reasons}") from None
    if not payload.get("success"):
        reasons = "; ".join(
            f"{entry.get('code', 'error')}: {entry.get('message', 'unknown error')}"
            for entry in payload.get("errors", [])
        ) or "respuesta sin success"
        raise RuntimeError(f"Cloudflare DNS API: {reasons}")
    return payload


def provision_target(target: str) -> None:
    env_file = ROOT / (".env.test" if target == "test" else ".env.production")
    if not env_file.is_file():
        raise RuntimeError(f"No existe {env_file.name}")
    env = read_env(env_file)
    token = (
        env.get("CF_DNS_API_TOKEN")
        or env.get("CLOUDFLARE_API_TOKEN")
        or env.get("CF_API_TOKEN")
        or env.get("CF_D1_ADMIN_TOKEN")
    )
    zone_id = env.get("CF_ZONE_ID")
    if not token or not zone_id:
        raise RuntimeError(
            f"{env_file.name} necesita CF_ZONE_ID y un token Cloudflare con Zone DNS Edit"
        )

    for hostname in WILDCARDS[target]:
        query = urllib.parse.urlencode({"name": hostname, "per_page": 100})
        path = f"/zones/{urllib.parse.quote(zone_id, safe='')}/dns_records?{query}"
        records = request(token, "GET", path).get("result", [])
        if records:
            for record in records:
                if not record.get("proxied"):
                    request(
                        token,
                        "PATCH",
                        f"/zones/{zone_id}/dns_records/{record['id']}",
                        {"proxied": True},
                    )
            print(f"DNS listo: {hostname} (proxied)")
            continue

        request(
            token,
            "POST",
            f"/zones/{zone_id}/dns_records",
            {
                "type": "AAAA",
                "name": hostname,
                "content": "100::",
                "ttl": 1,
                "proxied": True,
                "comment": f"Desk {target} wildcard Worker route",
            },
        )
        print(f"DNS creado: {hostname} (AAAA 100::, proxied)")


def main() -> int:
    args = sys.argv[1:]
    targets = ["production", "test"] if args == ["both"] else args
    if not targets or any(target not in WILDCARDS for target in targets):
        print("Uso: python3 scripts/provision-desk-dns.py [production|test|both]", file=sys.stderr)
        return 2
    try:
        for target in targets:
            provision_target(target)
    except (OSError, RuntimeError) as error:
        print(f"provision-desk-dns: {error}", file=sys.stderr)
        return 1
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
