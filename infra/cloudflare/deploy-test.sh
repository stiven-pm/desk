#!/usr/bin/env bash
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/../.." && pwd)"
cd "$ROOT"
bash "$(dirname "$0")/prepare-deploy.sh" test
bash "$(dirname "$0")/build-widget-assets.sh"
CFG="$ROOT/infra/cloudflare/wrangler.toml"

# shellcheck source=dashboard-build-env.sh
source "$(dirname "$0")/dashboard-build-env.sh"
export_dashboard_build_env test "$ROOT"

env -u CF_API_TOKEN -u CLOUDFLARE_API_TOKEN npx wrangler deploy --config "$CFG" --env test --env-file /dev/null
( cd "$ROOT/packages/dashboard" && npx @opennextjs/cloudflare build --dangerouslyUseUnsupportedNextVersion )
bash "$(dirname "$0")/sanitize-opennext-env.sh" dashboard
bash "$(dirname "$0")/verify-front-assets.sh" dashboard
env -u CF_API_TOKEN -u CLOUDFLARE_API_TOKEN npx wrangler deploy --config "$ROOT/packages/dashboard/wrangler.toml" --env test --env-file /dev/null

_env_test="$ROOT/.env.test"
_ops_standalone="$(python3 - "$_env_test" <<'PY' || true
import sys
from pathlib import Path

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
  export_ops_build_env test "$ROOT"
  ( cd "$ROOT/packages/ops-dashboard" && npx @opennextjs/cloudflare build --dangerouslyUseUnsupportedNextVersion )
  bash "$(dirname "$0")/sanitize-opennext-env.sh" ops-dashboard
  bash "$(dirname "$0")/verify-front-assets.sh" ops-dashboard
  env -u CF_API_TOKEN -u CLOUDFLARE_API_TOKEN npx wrangler deploy --config "$ROOT/packages/ops-dashboard/wrangler.toml" --env test --env-file /dev/null
else
  echo "deploy-test: skip desk-ops-dashboard (Ops en test-desk…/dashboard/ops)"
  if grep -q 'pattern = "test-desk.rekov.co"' "$ROOT/packages/ops-dashboard/wrangler.toml" 2>/dev/null; then
    ( cd "$ROOT/packages/ops-dashboard" && env -u CF_API_TOKEN -u CLOUDFLARE_API_TOKEN npx wrangler deploy --config wrangler.toml --env test --env-file /dev/null ) || true
  fi
fi

print_deploy_urls test "$ROOT"
CREEM_HOOK="$(_read_env_key "$ROOT/.env.test" PLATFORM_API_URL 2>/dev/null || _read_env_key "$ROOT/.env.test" NEXT_PUBLIC_API_URL 2>/dev/null || echo https://api-test-desk.rekov.co)"
echo "Creem test webhook: ${CREEM_HOOK}/webhooks/creem"
