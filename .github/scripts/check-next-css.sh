#!/usr/bin/env bash
# Sau next build (chạy trong apps/web): mọi luật class viết ở đầu dòng trong globals.css (vd. ".companion { … }") phải có trong
# CSS đã build (.next/static/**/*.css). Thiếu = cache Next/Turbopack cũ đã trả CSS cũ (13/12/2026: JS mới, CSS cũ) → fail.
#   check-next-css.sh [src/app/globals.css]
set -euo pipefail
src=${1:-src/app/globals.css}
built=$(mktemp)
trap 'rm -f "$built"' EXIT
find .next/static -type f -name '*.css' -exec cat {} + > "$built" 2>/dev/null || true
[ -s "$built" ] || { echo "::error::no built CSS under .next/static"; exit 1; }
n=0
missing=0
while IFS= read -r cls; do
  n=$((n + 1))
  if ! grep -qE -- "\\.${cls}([^A-Za-z0-9_-]|\$)" "$built"; then
    echo "::error::.${cls} (from ${src}) is missing in the built CSS: stale Next/Turbopack cache?"
    missing=1
  fi
done < <(grep -oE '^\.[A-Za-z][A-Za-z0-9_-]*[[:space:]]*[{,]' "$src" | sed -E 's/^\.//; s/[[:space:]]*[{,]$//' | sort -u)
[ "$n" -gt 0 ] || { echo "::error::no top-level class rules found in ${src}"; exit 1; }
echo "checked ${n} class rules of ${src} against the built CSS"
exit "$missing"
