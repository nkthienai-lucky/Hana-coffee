#!/usr/bin/env bash
# Phát hành production (SPEC-OPS-01 §4). Chỉ workflow Release gọi, sau khi release-check đã qua.
set -euo pipefail
source scripts/deploy-lib.sh

require_env CLOUDFLARE_API_TOKEN CLOUDFLARE_ACCOUNT_ID

d1() { npx wrangler d1 "$@" --config wrangler.jsonc --env=""; }

npm run build

# Mốc khôi phục trước khi đổi schema. Không xuất bản sao ở đây: repo và artifact đều công khai.
echo "Bookmark D1 Time Travel trước migration:"
d1 time-travel info DB
d1 migrations apply DB --remote

secrets="$(mktemp)"
trap 'rm -f "$secrets"' EXIT
add_generated_secrets "" "$secrets"

deploy_and_verify "$secrets"
