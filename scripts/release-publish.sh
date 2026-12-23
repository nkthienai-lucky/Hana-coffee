#!/usr/bin/env bash
# Tạo GitHub Release (kèm tag nếu chưa có) cho commit vừa deploy. Cần TAG, SHA, NOTES.
set -euo pipefail

# Tag có thể bị đẩy vào commit khác trong lúc chờ duyệt; khi đó `--target` bị bỏ qua trong im lặng.
refs="$(git ls-remote --tags "${REMOTE:-origin}" "$TAG" "$TAG^{}")"
at="$(awk -v t="refs/tags/$TAG" '$2 == t "^{}" { peeled = $1 } $2 == t { plain = $1 }
  END { print peeled ? peeled : plain }' <<<"$refs")"
if [[ -n "$at" && "$at" != "$SHA" ]]; then
  echo "::error::Tag $TAG đang trỏ $at, không phải commit đã deploy $SHA."
  exit 1
fi

if [[ -n "$at" ]]; then ref=(--verify-tag); else ref=(--target "$SHA"); fi

if ! gh release create "$TAG" "${ref[@]}" --title "$TAG" --notes "$NOTES"; then
  # GITHUB_TOKEN không tạo được tag nếu `main` đã đổi file workflow sau commit này.
  echo "::error::Production đã chạy $SHA nhưng chưa tạo được release. Đẩy tag bằng tài khoản của bạn: git fetch origin && git tag -a $TAG $SHA -m $TAG && git push origin $TAG ; rồi bấm \"Re-run failed jobs\"."
  exit 1
fi
