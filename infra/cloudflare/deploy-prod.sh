#!/usr/bin/env bash
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/../.." && pwd)"
cd "$ROOT"
bash "$(dirname "$0")/prepare-deploy.sh" production
bash "$(dirname "$0")/build-widget-assets.sh"
CFG="$ROOT/infra/cloudflare/wrangler.toml"

# shellcheck source=dashboard-build-env.sh
source "$(dirname "$0")/dashboard-build-env.sh"
export_dashboard_build_env production "$ROOT"

env -u CF_API_TOKEN -u CLOUDFLARE_API_TOKEN npx wrangler deploy --config "$CFG" --env="" --env-file /dev/null
( cd "$ROOT/packages/dashboard" && npx @opennextjs/cloudflare build --dangerouslyUseUnsupportedNextVersion )
bash "$(dirname "$0")/sanitize-opennext-env.sh" dashboard
bash "$(dirname "$0")/verify-front-assets.sh" dashboard
env -u CF_API_TOKEN -u CLOUDFLARE_API_TOKEN npx wrangler deploy --config "$ROOT/packages/dashboard/wrangler.toml" --env="" --env-file /dev/null

# Ops UI vive en packages/dashboard (/dashboard/ops). Solo desplegamos el worker
# standalone si OPS_STANDALONE_URL apunta a un host propio (legacy ops-desk.*).
_env_prod="$ROOT/.env.production"
_ops_standalone="$(python3 - "$_env_prod" <<'PY' || true
import sys
from pathlib import Path
from urllib.parse import urlparse

def read_key(path, key):
    if not path.is_file():
        return ""
    for line in path.read_text().splitlines():
        s = line.strip()
        if not s or s.startswith("#") or "=" not in s:
            continue
        k, v = s.split("=", 1)
        if k.strip() == key:
            return v.strip()
    return ""

path = Path(sys.argv[1])
standalone = read_key(path, "OPS_STANDALONE_URL") or read_key(path, "OPS_DASHBOARD_URL")
if standalone:
    print(standalone)
    raise SystemExit(0)
ops = read_key(path, "NEXT_PUBLIC_OPS_APP_URL") or read_key(path, "OPS_APP_URL")
if ops and "/dashboard/ops" in ops:
    raise SystemExit(2)
print(ops)
PY
)"
if [[ "${_ops_standalone}" != "" ]]; then
  source "$(dirname "$0")/dashboard-build-env.sh"
  export_ops_build_env production "$ROOT"
  ( cd "$ROOT/packages/ops-dashboard" && npx @opennextjs/cloudflare build --dangerouslyUseUnsupportedNextVersion )
  bash "$(dirname "$0")/sanitize-opennext-env.sh" ops-dashboard
  bash "$(dirname "$0")/verify-front-assets.sh" ops-dashboard
  env -u CF_API_TOKEN -u CLOUDFLARE_API_TOKEN npx wrangler deploy --config "$ROOT/packages/ops-dashboard/wrangler.toml" --env="" --env-file /dev/null
else
  echo "deploy-prod: skip desk-ops-dashboard (Ops en desk.rekov.co/dashboard/ops)"
  # Quitar custom domain huérfano si un deploy anterior lo dejó en el host principal.
  if grep -q 'pattern = "desk.rekov.co"' "$ROOT/packages/ops-dashboard/wrangler.toml" 2>/dev/null; then
    echo "warn: redeploy desk-ops-dashboard workers.dev to drop desk.rekov.co route" >&2
    ( cd "$ROOT/packages/ops-dashboard" && env -u CF_API_TOKEN -u CLOUDFLARE_API_TOKEN npx wrangler deploy --config wrangler.toml --env="" --env-file /dev/null ) || true
  fi
fi

print_deploy_urls production "$ROOT"
