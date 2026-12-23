#!/usr/bin/env bash
set -euo pipefail
[[ "${SAFETY_SHA:?}" == "${GITHUB_SHA:?}" && "$GITHUB_SHA" =~ ^[a-f0-9]{40}$ ]]
[[ "${PREVIOUS:?}" =~ ^[a-f0-9-]{36}$ && "${CLOUDFLARE_ACCOUNT_ID:?}" =~ ^[a-f0-9]{32}$ ]]
: "${CLOUDFLARE_API_TOKEN:?}"
worker="ops/cloud/node_modules/.bin/wrangler"
active(){
  curl -fsS --max-time 15 -H "Authorization: Bearer $CLOUDFLARE_API_TOKEN" "https://api.cloudflare.com/client/v4/accounts/$CLOUDFLARE_ACCOUNT_ID/workers/scripts/sonicshrink/deployments" |
    jq -er 'select(.success) | .result.deployments | max_by(.created_on) | .versions | select(length==1 and .[0].percentage==100) | .[0].version_id'
}
[[ "$(active)" == "$PREVIOUS" ]]
curl -fsS --max-time 12 https://api.weartrendora.com/v1/tools | jq -e 'index("mp4")!=null and index("mp3")!=null'
"$worker" versions upload --message "$GITHUB_SHA" | tee "$RUNNER_TEMP/version.log"
next=$(sed -nE 's/.*Worker Version ID: ([0-9a-f-]{36}).*/\1/p' "$RUNNER_TEMP/version.log")
[[ "$next" =~ ^[a-f0-9-]{36}$ && "$next" != "$PREVIOUS" && "$(active)" == "$PREVIOUS" ]]
rollback(){
  current=$(active) || { echo "Deployment state unknown, check Cloudflare immediately"; return 1; }
  [[ "$current" == "$PREVIOUS" ]] && return 0
  [[ "$current" == "$next" ]] || { echo "Unexpected version, refusing overwrite"; return 1; }
  "$worker" versions deploy "$PREVIOUS@100%" -y && [[ "$(active)" == "$PREVIOUS" ]]
}
trap 'rollback' EXIT
"$worker" versions deploy "$next@100%" -y
for i in {1..8}; do
  if [[ "$(active)" == "$next" ]] && python3 ops/live-check.py "$GITHUB_SHA"; then
    trap - EXIT
    exit 0
  fi
  sleep 6
done
exit 1
