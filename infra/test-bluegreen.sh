#!/usr/bin/env bash
# Thử blue-green ở máy (không cần VPS): stub thay api/web, Traefik và infra/deploy.sh thật, một client gọi liên tục qua
# alias web:3000 / api:8080. Đạt khi không request nào lỗi qua: cutover từ service cũ, switch api/web, rollback, bản lỗi.
#   DOCKER_HOST=unix:///path/docker.sock infra/test-bluegreen.sh      (chạy từ gốc repo)
set -euo pipefail
cd "$(dirname "$0")/.."

P=sobbgtest
TMP=$(mktemp -d)
ENV=$TMP/env
export SOB_PROJECT=$P SOB_STATE=$TMP/active-color DRAIN=${DRAIN:-3} HEALTH_TIMEOUT_API=60 HEALTH_TIMEOUT_WEB=60
export SOB_COMPOSE="docker compose -p $P --env-file $ENV -f infra/compose.yml -f infra/test/compose.bluegreen.yml"
LEGACY="$SOB_COMPOSE -f infra/test/compose.legacy.yml"
compose() { $SOB_COMPOSE "$@"; }
cleanup() { $LEGACY down -v --remove-orphans >/dev/null 2>&1 || true; rm -r "$TMP"; }
trap cleanup EXIT

set_env() { # API_TAG WEB_TAG
  printf 'IMAGE_TAG=x\nAPI_TAG=%s\nWEB_TAG=%s\nPOSTGRES_PASSWORD=x\nTUNNEL_TOKEN=x\nAPP_BASE_URL=http://x\nRUNNER_DB_USER=x\nRUNNER_DB_PASSWORD=x\n' "$1" "$2" > "$ENV"
}
pass=0; failn=0
check() { if eval "$2"; then echo "ok   - $1"; pass=$((pass + 1)); else echo "FAIL - $1"; failn=$((failn + 1)); fi; }
served() { compose exec -T client curl -s "http://$1"; }
running() { [ "$(docker inspect -f '{{.State.Running}}' "$P-$1-1" 2>/dev/null)" = true ]; }
exists() { docker inspect "$P-$1-1" >/dev/null 2>&1; }

set_env v1 v1
echo "== 0. stack cũ: service api/web, client gọi liên tục"
$LEGACY up -d --quiet-pull api web client >/dev/null 2>&1
sleep 3

echo "== 1. cutover lần đầu: legacy -> blue (như job deploy)"
infra/deploy.sh ensure api
infra/deploy.sh ensure web
$SOB_COMPOSE up -d --remove-orphans traefik client 2>/dev/null
check "status api=blue web=blue" '[ "$(infra/deploy.sh status | tr "\n" " ")" = "api=blue web=blue " ]'
check "legacy containers removed" '! exists api && ! exists web'
check "served v1" '[ "$(served web:3000/)" = "page v1" ] && served api:8080/api/actuator/health | grep -q "UP v1"'

echo "== 2. ensure lần nữa: không đổi gì (idempotent)"
infra/deploy.sh ensure api
check "still blue, green never created" '[ "$(infra/deploy.sh status | head -1)" = api=blue ] && ! exists api-green'

echo "== 3. bản mới v2: api rồi web"
set_env v2 v2
infra/deploy.sh switch api
infra/deploy.sh switch web
check "status api=green web=green" '[ "$(infra/deploy.sh status | tr "\n" " ")" = "api=green web=green " ]'
check "served v2" '[ "$(served web:3000/)" = "page v2" ] && served api:8080/api/actuator/health | grep -q "UP v2"'
check "blue kept stopped for rollback" 'exists api-blue && ! running api-blue && exists web-blue && ! running web-blue'
$SOB_COMPOSE up -d --remove-orphans traefik client 2>/dev/null
check "--remove-orphans keeps idle colors" 'exists api-blue && exists web-blue'

echo "== 4. rollback api về blue (image v1 cũ)"
infra/deploy.sh rollback api
check "api back to v1 on blue" '[ "$(infra/deploy.sh status | head -1)" = api=blue ] && served api:8080/api/actuator/health | grep -q "UP v1" && ! running api-green'

echo "== 5. bản lỗi không bao giờ healthy: job phải fail, bản cũ vẫn phục vụ"
set_env broken v2
export HEALTH_TIMEOUT_API=20
if infra/deploy.sh switch api; then broken_rc=0; else broken_rc=$?; fi
check "switch exits non-zero" '[ "$broken_rc" -ne 0 ]'
check "api still blue v1, broken green stopped" '[ "$(infra/deploy.sh status | head -1)" = api=blue ] && served api:8080/api/actuator/health | grep -q "UP v1" && ! running api-green'

sleep 2
compose logs --no-log-prefix client > "$TMP/client.log" 2>/dev/null
ok_line='^web=\[page [a-z0-9]+ 200\] api=\[UP [a-z0-9]+ 200\]$'
total=$(grep -c '^web=' "$TMP/client.log" || true)
bad=$(grep '^web=' "$TMP/client.log" | grep -cvE "$ok_line" || true)
echo "client: $total vòng (mỗi vòng 1 request web + 1 request api qua alias), $bad vòng có lỗi"
grep '^web=' "$TMP/client.log" | grep -vE "$ok_line" | sort | uniq -c | head || true
echo "phiên bản client đã thấy:"; grep -oE 'page [a-z0-9]+|UP [a-z0-9]+' "$TMP/client.log" | sort | uniq -c
check "zero failed requests during steps 0-5 (total $total)" '[ "$total" -gt 100 ] && [ "$bad" -eq 0 ]'

echo "== 6. Traefik khởi động lại: route còn nguyên (volume)"
compose restart traefik >/dev/null 2>&1
sleep 3
check "routes survive a traefik restart" 'served api:8080/api/actuator/health | grep -q "UP v1" && [ "$(served web:3000/)" = "page v2" ]'

echo "$pass passed, $failn failed"
[ "$failn" -eq 0 ]
