#!/usr/bin/env bash
# Migration, dữ liệu giả, deploy rồi kiểm /api/health (SPEC-OPS-01 §3, §4).
set -euo pipefail

if [[ -z "${CLOUDFLARE_API_TOKEN:-}" || -z "${CLOUDFLARE_ACCOUNT_ID:-}" || -z "${COUNTER_DEV_TOKEN:-}" ]]; then
  echo "::warning::Bỏ qua deploy staging: chưa đặt đủ secret Cloudflare (xem DOC-06 §4)."
  exit 0
fi

d1() { npx wrangler d1 "$@" --config wrangler.jsonc --env staging --remote; }
d1 migrations apply DB
d1 execute DB --file seed/dev.sql

CLOUDFLARE_ENV=staging npm run build

secrets="$(mktemp)"
trap 'rm -f "$secrets"' EXIT
# SESSION_SECRET chỉ tạo một lần để phiên đang mở không bị mất sau mỗi lần deploy.
# Chỉ bỏ qua lỗi "Worker chưa tồn tại" (lần deploy đầu); lỗi khác phải dừng để không đổi khóa phiên.
if ! existing="$(npx wrangler secret list --config wrangler.jsonc --env staging 2>&1)"; then
  if ! grep -qE '10007|Worker ".*not found|This Worker does not exist' <<<"$existing"; then
    echo "$existing" >&2
    exit 1
  fi
  existing=""
fi
{
  printf 'COUNTER_DEV_TOKEN=%s\n' "$COUNTER_DEV_TOKEN"
  if ! grep -q SESSION_SECRET <<<"$existing"; then
    printf 'SESSION_SECRET=%s\n' "$(openssl rand -hex 32)"
  fi
} >"$secrets"

output="$(npx wrangler deploy --secrets-file "$secrets" | tee /dev/stderr)"
url="$(grep -oE 'https://[a-z0-9.-]+\.workers\.dev' <<<"$output" | head -1)"
curl --fail --retry 10 --retry-delay 3 --retry-all-errors "$url/api/health"
