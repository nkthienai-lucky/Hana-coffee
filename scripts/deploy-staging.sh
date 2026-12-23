#!/usr/bin/env bash
# Migration, dữ liệu giả, deploy rồi kiểm /api/health (SPEC-OPS-01 §3, §4).
set -euo pipefail
source scripts/deploy-lib.sh

require_env CLOUDFLARE_API_TOKEN CLOUDFLARE_ACCOUNT_ID COUNTER_DEV_TOKEN

d1() { npx wrangler d1 "$@" --config wrangler.jsonc --env staging --remote; }
d1 migrations apply DB
d1 execute DB --file seed/dev.sql

CLOUDFLARE_ENV=staging npm run build

secrets="$(mktemp)"
trap 'rm -f "$secrets"' EXIT
printf 'COUNTER_DEV_TOKEN=%s\n' "$COUNTER_DEV_TOKEN" >"$secrets"
add_generated_secrets staging "$secrets"

deploy_and_verify "$secrets"
