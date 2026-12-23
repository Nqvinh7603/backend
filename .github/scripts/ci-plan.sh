#!/usr/bin/env bash
# Kế hoạch của một lần chạy Platform (job changes). Đọc biến môi trường, in "tên=giá trị" cho $GITHUB_OUTPUT:
#   web / api / runner            true = app có thay đổi: phải build và giao (main)
#   web_tests / api_tests / runner_tests
#                                 run = phải test trong lần chạy này; proven = đúng cây này đã xanh ở PR; none = app không đổi
#   api_image_tag                 tag image API prod phải chạy (trống = không đụng)
# Vào: EVENT, API_ONLY, WEB_ONLY, WEB, API, RUNNER (paths-filter), WEB_SEED, API_SEED, RUNNER_SEED (đổi lockfile / workflow:
# main phải chạy test để ghi lại cache dùng chung), WEB_PROVEN, API_PROVEN, RUNNER_PROVEN, API_TAG_WANT, API_IMAGE_EXISTS.
set -euo pipefail
API=${API:-}
# Image API của nội dung hiện tại chưa có (main) = lần build API trước bị lỡ: build lại.
if [ -n "${API_TAG_WANT:-}" ] && [ "${API_IMAGE_EXISTS:-}" != true ] && [ "$API" != true ]; then
  echo "::notice::sob-api:$API_TAG_WANT missing on GHCR: rebuilding API although apps/api did not change" >&2
  API=true
fi
wanted() { # <app> <có đổi>
  if [ "${API_ONLY:-}" = true ]; then [ "$1" = api ]; return; fi
  if [ "${WEB_ONLY:-}" = true ]; then [ "$1" = web ]; return; fi
  [ "$EVENT" = workflow_dispatch ] || [ "$2" = true ]
}
plan() { # <app> <có đổi> <seed> <proven>
  local build=false tests=none
  if wanted "$1" "$2"; then
    build=true
    tests=run
    # Chỉ push main mới được dựa vào kết quả của PR.
    if [ "$EVENT" = push ] && [ "$4" = true ] && [ "$3" != true ]; then tests=proven; fi
  fi
  echo "$1=$build"
  echo "$1_tests=$tests"
}
out=$(
  plan web "${WEB:-}" "${WEB_SEED:-}" "${WEB_PROVEN:-}"
  plan api "$API" "${API_SEED:-}" "${API_PROVEN:-}"
  plan runner "${RUNNER:-}" "${RUNNER_SEED:-}" "${RUNNER_PROVEN:-}"
)
echo "$out"
# Prod chỉ đổi sang tag này khi image đã có hoặc lần chạy này sẽ build nó.
tag=""
if [ -n "${API_TAG_WANT:-}" ] && { [ "${API_IMAGE_EXISTS:-}" = true ] || grep -qx 'api=true' <<<"$out"; }; then tag=$API_TAG_WANT; fi
echo "api_image_tag=$tag"
