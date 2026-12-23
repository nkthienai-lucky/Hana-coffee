# Phần dùng chung của các script deploy. Chỉ để `source`.

require_env() {
  local missing=() name
  for name in "$@"; do
    [[ -n "${!name:-}" ]] || missing+=("$name")
  done
  if ((${#missing[@]})); then
    echo "::error::Thiếu biến: ${missing[*]} (xem DOC-06 §4)."
    exit 1
  fi
}

release_version() {
  # Lấy commit đang checkout: khi phát hành từ tag, GITHUB_SHA là commit của `main`.
  # `set -e` không có tác dụng trong `$(...)` nên từng bước phải tự dừng.
  local version sha
  version="$(node -p 'require("./package.json").version')" || return 1
  sha="$(git rev-parse HEAD)" || return 1
  printf '%s+%s' "$version" "${sha:0:7}"
}

# Ghi vào file secret của lần deploy. Các khóa này chỉ tạo một lần: đổi SESSION_SECRET làm mất phiên
# đang mở, đổi PIN_PEPPER làm mã admin đã đặt hết dùng được.
# Chỉ bỏ qua lỗi "Worker chưa tồn tại" (lần deploy đầu); lỗi khác phải dừng để không đổi khóa.
add_generated_secrets() { # <env|""> <file>
  local existing name key
  if ! existing="$(npx wrangler secret list --config wrangler.jsonc --env "$1" 2>&1)"; then
    if ! grep -qE '10007|Worker ".*not found|This Worker does not exist' <<<"$existing"; then
      echo "$existing" >&2
      return 1
    fi
    existing=""
  fi
  for name in SESSION_SECRET PIN_PEPPER ZALO_WEBHOOK_SECRET; do
    if ! grep -q "$name" <<<"$existing"; then
      key="$(openssl rand -hex 32)" || return 1
      printf '%s=%s\n' "$name" "$key" >>"$2"
    fi
  done
}

# Deploy bản đã build rồi đợi health trả đúng commit.
deploy_and_verify() { # <secretsFile>
  local version output url args=()
  version="$(release_version)"
  [[ -s "$1" ]] && args=(--secrets-file "$1")
  output="$(npx wrangler deploy --var "VERSION:$version" "${args[@]}" | tee /dev/stderr)"
  url="$(grep -oE 'https://[a-z0-9.-]+\.workers\.dev' <<<"$output" | head -1)" || {
    echo "::error::Deploy xong nhưng không thấy địa chỉ workers.dev để kiểm /api/health."
    return 1
  }
  node scripts/check-health.mjs "$url" "$version"
}
