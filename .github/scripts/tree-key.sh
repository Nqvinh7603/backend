#!/usr/bin/env bash
# Khoá nội dung (24 ký tự hex) của một nhóm đường dẫn tại HEAD, tính từ id tree/blob của git: cùng nội dung thì cùng khoá,
# dù nằm ở commit nào (merge commit trên main = merge ref của PR khi nhánh đã cập nhật với main).
#   tree-key.sh --app web     các đường dẫn dưới "web:" trong .github/ci-paths.yml ("thư-mục/**" → thư-mục)
#   tree-key.sh path...       đường dẫn tính từ gốc repo
# TREE_KEY_SALT (tuỳ chọn): trộn thêm đầu vào không phải file (vd. biến lúc build).
set -euo pipefail
top=$(git rev-parse --show-toplevel)
paths=()
if [ "${1:-}" = "--app" ]; then
  [ -n "${2:-}" ] || { echo "usage: tree-key.sh --app <name>" >&2; exit 2; }
  while IFS= read -r p; do paths+=("$p"); done < <(awk -v app="$2" '
    /^[^[:space:]#][^:]*:[[:space:]]*$/ { cur = $1; sub(/:$/, "", cur); next }
    cur == app && /^[[:space:]]*-[[:space:]]/ {
      p = $0; sub(/^[[:space:]]*-[[:space:]]*/, "", p); sub(/[[:space:]]+#.*$/, "", p); gsub(/"/, "", p); sub(/\/\*\*$/, "", p); print p
    }' "$top/.github/ci-paths.yml")
  [ ${#paths[@]} -gt 0 ] || { echo "tree-key.sh: no paths for app '$2'" >&2; exit 1; }
else
  [ $# -gt 0 ] || { echo "usage: tree-key.sh path..." >&2; exit 2; }
  paths=("$@")
fi
for p in "${paths[@]}"; do
  case "$p" in *'*'* | *'?'* | *'['*) echo "tree-key.sh: unsupported glob '$p' (use dir/** or a file path)" >&2; exit 1 ;; esac
done
sha() { if command -v sha256sum >/dev/null; then sha256sum; else shasum -a 256; fi; }
{ printf 'salt=%s\n' "${TREE_KEY_SALT:-}"; git -C "$top" ls-tree --full-tree HEAD -- "${paths[@]}"; } | sha | cut -c1-24
