#!/usr/bin/env bash
# Chọn tag và commit để phát hành. Dùng: bash scripts/release-target.sh [vX.Y.Z]
# Tag chưa có thì lấy HEAD; tag được tạo ở bước GitHub Release, sau khi duyệt và deploy.
set -euo pipefail

tag="${1:-}"
[[ -n "$tag" ]] || tag="v$(node -p 'require("./package.json").version')"
# Kiểm trước khi ghi ra GITHUB_OUTPUT để không chèn được dòng khác.
if [[ ! "$tag" =~ ^v[0-9]+\.[0-9]+\.[0-9]+$ ]]; then
  echo "::error::Tag phải có dạng vX.Y.Z" >&2
  exit 1
fi
sha="$(git rev-parse --verify -q "refs/tags/$tag^{commit}" || git rev-parse HEAD)"
printf 'tag=%s\nsha=%s\n' "$tag" "$sha"
