#!/usr/bin/env bash
# Blue-green cho api và web (infra/README.md). Chạy trên VPS từ gốc repo (job deploy) hoặc tay khi rollback.
#
#   infra/deploy.sh switch   api|web   bật màu đang nghỉ với image (web rsync: WEB_RELEASE)/env hiện tại trong ~/sob/.env, đợi healthy, chuyển route,
#                                      đợi DRAIN giây, dừng màu cũ. Lỗi health: dừng màu mới, giữ màu cũ, exit 1.
#   infra/deploy.sh ensure   api|web   chỉ switch khi chưa có màu nào đang chạy (lần đầu / sau sự cố / còn service cũ).
#   infra/deploy.sh rollback api|web   bật lại container của màu đang nghỉ (image / release cũ còn giữ), chuyển route về đó, dừng màu hiện tại.
#   infra/deploy.sh routes             viết lại routes.yml theo trạng thái đang lưu (không bật / dừng gì).
#   infra/deploy.sh status             in màu đang chạy của mỗi app (và chế độ web: image / rsync + release).
#
# Trạng thái: file SOB_STATE (mặc định ~/sob/active-color), dạng "api=blue" / "web=green". "legacy" = container của service
# api/web trước blue-green (chỉ có ở lần cutover đầu tiên).
set -euo pipefail

PROJECT=${SOB_PROJECT:-sob}
STATE=${SOB_STATE:-$HOME/sob/active-color}
HEALTH_TIMEOUT_API=${HEALTH_TIMEOUT_API:-300}
HEALTH_TIMEOUT_WEB=${HEALTH_TIMEOUT_WEB:-180}
DRAIN=${DRAIN:-10}
TRAEFIK_IMAGE=${TRAEFIK_IMAGE:-traefik:v3.7.20}
ENV_FILE=${SOB_ENV:-$HOME/sob/.env}
# Web chạy từ thư mục release thay vì image (WEB_DEPLOY_MODE=rsync trong ~/sob/.env, infra/README.md): thêm override.
WEB_FILES=""
grep -qx 'WEB_DEPLOY_MODE=rsync' "$ENV_FILE" 2>/dev/null && WEB_FILES=" -f infra/compose.web-release.yml"
# Lệnh compose đầy đủ; test đổi sang file override và env riêng.
read -r -a COMPOSE <<< "${SOB_COMPOSE:-docker compose -p $PROJECT --env-file $ENV_FILE -f infra/compose.yml$WEB_FILES}"

compose() { "${COMPOSE[@]}" "$@"; }
log() { echo "[deploy] $*"; }
fail() { echo "::error::$*" >&2; exit 1; }

port_of() { case $1 in api) echo 8080 ;; web) echo 3000 ;; *) fail "unknown app: $1" ;; esac; }
other() { [ "$1" = blue ] && echo green || echo blue; }

# Container (id) của một service compose trong project, kể cả đã dừng.
container_of() {
  docker ps -aq --filter "label=com.docker.compose.project=$PROJECT" --filter "label=com.docker.compose.service=$1" | head -1
}
is_running() {
  local id; id=$(container_of "$1")
  [ -n "$id" ] && [ "$(docker inspect -f '{{.State.Running}}' "$id")" = true ]
}

# Màu đang nhận traffic: theo file trạng thái nếu container đó còn chạy, không thì suy từ container đang chạy.
active_of() {
  local app=$1 saved=""
  [ -f "$STATE" ] && saved=$(grep "^$app=" "$STATE" | tail -1 | cut -d= -f2 || true)
  case $saved in
    blue|green) is_running "$app-$saved" && { echo "$saved"; return; } ;;
    legacy) is_running "$app" && { echo legacy; return; } ;;
  esac
  if is_running "$app-blue"; then echo blue
  elif is_running "$app-green"; then echo green
  elif is_running "$app"; then echo legacy
  else echo none
  fi
}

save_state() {
  local app=$1 color=$2 tmp
  mkdir -p "$(dirname "$STATE")"
  tmp=$(mktemp "$STATE.XXXXXX")
  { [ -f "$STATE" ] && grep -v "^$app=" "$STATE" || true; echo "$app=$color"; } > "$tmp"
  mv "$tmp" "$STATE"
}

# Host trong mạng compose của một màu. legacy: tên container cũ (alias "api"/"web" giờ thuộc Traefik nên phải gọi tên riêng).
upstream_of() {
  local app=$1 color=$2
  case $color in
    blue|green) echo "$app-$color" ;;
    legacy) docker inspect -f '{{.Name}}' "$(container_of "$app")" | sed 's#^/##' ;;
    *) echo "$app-blue" ;; # chưa có gì chạy: route sẵn về blue, switch sẽ bật nó
  esac
}

# Viết routes.yml (atomic: file tạm rồi mv, Traefik theo dõi thư mục) vào volume traefik-routes bằng image Traefik.
write_routes() {
  local api_host=$1 web_host=$2
  log "routes: api -> $api_host, web -> $web_host"
  cat <<EOF | docker run --rm -i --network none --entrypoint sh -v "${PROJECT}_traefik-routes:/routes" "$TRAEFIK_IMAGE" \
    -c 'cat > /routes/routes.tmp && mv /routes/routes.tmp /routes/routes.yml'
# Viết bởi infra/deploy.sh. Không sửa tay.
http:
  routers:
    web:
      entryPoints: [web]
      rule: "PathPrefix(\`/\`)"
      service: web
      middlewares: [same-headers]
    api:
      entryPoints: [api]
      rule: "PathPrefix(\`/\`)"
      service: api
      middlewares: [same-headers]
    # WebSocket của "Đấu nhanh 1v1" (/api/ws/duel): không dựa vào rewrite /api/* của Next.js cho upgrade
    # (không được đảm bảo), nên trên cửa web (tunnel đi vào) đường này đi thẳng tới api. Traefik tự chuyển upgrade WebSocket; luật dài hơn nên ưu tiên hơn "/".
    api-ws:
      entryPoints: [web]
      rule: "PathPrefix(\`/api/ws/\`)"
      service: api
      middlewares: [same-headers]
  middlewares:
    # Bỏ các header chỉ Traefik thêm, để app nhận đúng những gì nó nhận trước khi có Traefik.
    same-headers:
      headers:
        customRequestHeaders:
          X-Forwarded-Port: ""
          X-Forwarded-Server: ""
          X-Real-Ip: ""
  services:
    web:
      loadBalancer:
        servers: [{ url: "http://$web_host:3000" }]
    api:
      loadBalancer:
        servers: [{ url: "http://$api_host:8080" }]
EOF
}

render_routes() {
  # $1/$2 ghi đè màu của một app (app color); mặc định là màu đang chạy.
  local api web
  api=$(active_of api); web=$(active_of web)
  [ "${1:-}" = api ] && api=$2
  [ "${1:-}" = web ] && web=$2
  write_routes "$(upstream_of api "$api")" "$(upstream_of web "$web")"
}

# Tạo container + volume Traefik (chưa chạy) để viết route TRƯỚC khi Traefik nhận alias "api"/"web" lần đầu.
prepare_traefik() { compose up --no-start --no-recreate --no-deps traefik >/dev/null 2>&1; }

ensure_traefik() {
  compose up -d --no-deps traefik >/dev/null 2>&1
  local i
  for i in $(seq 1 30); do
    [ "$(docker inspect -f '{{.State.Health.Status}}' "$(container_of traefik)" 2>/dev/null)" = healthy ] && return 0
    sleep 1
  done
  fail "traefik is not healthy"
}

# Đợi Traefik nạp route mới: server của service app@file là host mong đợi và đã có router.
wait_traefik_route() {
  local app=$1 host=$2 port i
  port=$(port_of "$app")
  for i in $(seq 1 30); do
    if compose exec -T traefik wget -qO- "http://127.0.0.1:8081/api/http/services/$app@file" 2>/dev/null \
        | grep -q "\"http://$host:$port\""; then
      return 0
    fi
    sleep 1
  done
  return 1
}

wait_healthy() {
  local svc=$1 timeout=$2 id status waited=0
  id=$(container_of "$svc")
  while [ "$waited" -lt "$timeout" ]; do
    status=$(docker inspect -f '{{if .State.Health}}{{.State.Health.Status}}{{else}}none{{end}}' "$id" 2>/dev/null || echo gone)
    case $status in
      healthy) log "$svc healthy after ${waited}s"; return 0 ;;
      unhealthy|gone) break ;;
    esac
    [ "$(docker inspect -f '{{.State.Running}}' "$id" 2>/dev/null)" = true ] || break
    sleep 2; waited=$((waited + 2))
  done
  log "$svc not healthy (status: ${status:-?}, ${waited}s)"
  return 1
}

stop_color() {
  local app=$1 color=$2
  case $color in
    blue|green) compose stop "$app-$color" >/dev/null ;;
    legacy) docker stop -t 30 "$(container_of "$app")" >/dev/null ;;
  esac
}

# mode: switch (tạo/cập nhật màu mới theo compose) | rollback (chỉ bật lại container sẵn có của màu đang nghỉ).
cutover() {
  local app=$1 mode=$2 cur new timeout
  cur=$(active_of "$app")
  case $cur in blue|green) new=$(other "$cur") ;; *) new=blue ;; esac
  [ "$app" = api ] && timeout=$HEALTH_TIMEOUT_API || timeout=$HEALTH_TIMEOUT_WEB
  log "$app: $cur -> $new ($mode)"

  if [ "$mode" = rollback ]; then
    [ -n "$(container_of "$app-$new")" ] || fail "$app-$new has no container to roll back to"
    docker start "$(container_of "$app-$new")" >/dev/null
  else
    # --no-deps: db đã chạy; chỉ đụng tới màu mới, màu cũ vẫn phục vụ. Flyway của api mới chạy lúc này (README: expand/contract).
    compose up -d --no-deps "$app-$new"
  fi

  if ! wait_healthy "$app-$new" "$timeout"; then
    compose logs --tail 80 "$app-$new" || true
    stop_color "$app" "$new"
    fail "$app-$new failed its health check; $app-$cur keeps serving"
  fi

  prepare_traefik
  render_routes "$app" "$new"
  ensure_traefik
  if ! wait_traefik_route "$app" "$app-$new"; then
    render_routes "$app" "$cur"
    stop_color "$app" "$new"
    fail "traefik did not pick up the $app route; rolled back to $app-$cur"
  fi
  save_state "$app" "$new"
  log "$app now served by $app-$new"

  if [ "$cur" != none ]; then
    sleep "$DRAIN" # request đang chạy trên màu cũ chạy nốt; Traefik không gửi request mới tới đó nữa
    stop_color "$app" "$cur"
    log "$app-$cur stopped"
  fi
}

cmd=${1:-}
case $cmd in
  switch) cutover "${2:?app}" switch ;;
  rollback) cutover "${2:?app}" rollback ;;
  ensure)
    app=${2:?app}; cur=$(active_of "$app")
    case $cur in
      blue|green) log "$app already served by $app-$cur"; prepare_traefik; render_routes; ensure_traefik ;;
      *) cutover "$app" switch ;;
    esac ;;
  routes) prepare_traefik; render_routes; ensure_traefik ;;
  status)
    for app in api web; do echo "$app=$(active_of "$app")"; done
    if [ -n "$WEB_FILES" ]; then echo "web mode=rsync release=$(grep '^WEB_RELEASE=' "$ENV_FILE" | tail -1 | cut -d= -f2-)"; else echo "web mode=image"; fi ;;
  *) sed -n '2,12p' "$0"; exit 2 ;;
esac
