#!/usr/bin/env bash
# Watchdog tự chữa cho steelreed.com (infra/README-watchdog.md). Cron của user admin gọi mỗi phút; job deploy cài.
# Chỉ đụng container của project compose "sob", tìm bằng nhãn nên chạy được cả layout cũ (web, api) lẫn blue-green
# (web-blue/green, api-blue/green, traefik). Tunnel luôn là service "tunnel".
#
# 1. GET / và /api/actuator/health qua Cloudflare (10s). Hỏng = 5xx hay không trả lời.
# 2. Hỏng 3 phút liền: restart tunnel.
# 3. Vẫn hỏng 2 phút sau: kiểm api/web (và traefik) trong mạng; restart container đang chạy mà không khoẻ. Bỏ qua bước
#    này khi job deploy đang chạy (~/sob/deploying). Rồi báo chủ site qua mail_outbox của app.
# 4. Tối đa 3 lần restart / giờ, sau đó chỉ báo. Hết hỏng thì báo đã ổn (nếu đã ra tay hay đã báo).
# Tắt: touch ~/sob/watchdog.off
set -u
export PATH="$PATH:/usr/local/bin:/usr/bin:/bin" # cron có PATH tối thiểu

SOB_DIR=${SOB_DIR:-$HOME/sob}
SITE=${WATCHDOG_SITE:-https://steelreed.com}
NOW=${WATCHDOG_NOW:-$(date +%s)}
UA="SteelReed-watchdog/1 (uptime monitor)" # "monitor" khớp BOT trong apps/web/src/features/acquisition/source.ts
FAILS_BEFORE_TUNNEL=3
APP_CHECK_AFTER=120     # giây sau khi restart tunnel
NEW_ROUND_AFTER=900     # vẫn hỏng 15 phút sau lần ra tay cuối: làm lại từ bước 2
MAX_RESTARTS_PER_HOUR=3
DEPLOY_LOCK_MAX_AGE=1800 # job deploy timeout 15 phút; khoá cũ hơn là sót (runner chết giữa chừng)
LOG_MAX_BYTES=262144

LOG=$SOB_DIR/watchdog.log
STATE=$SOB_DIR/watchdog.state
RESTARTS=$SOB_DIR/watchdog.restarts
LOCK=$SOB_DIR/deploying

mkdir -p "$SOB_DIR"
[ -e "$SOB_DIR/watchdog.off" ] && exit 0

# Một lần chạy một lúc (một vòng có thể quá 1 phút khi restart chậm).
if command -v flock >/dev/null 2>&1; then
  exec 9>"$SOB_DIR/watchdog.lock"
  flock -n 9 || exit 0
fi

if [ -f "$LOG" ] && [ "$(wc -c <"$LOG")" -gt "$LOG_MAX_BYTES" ]; then mv -f "$LOG" "$LOG.1"; fi
log() { printf '%s %s\n' "$(date -u -d "@$NOW" '+%F %TZ' 2>/dev/null || date -u -r "$NOW" '+%F %TZ')" "$*" >>"$LOG"; }

# Trạng thái của sự cố đang diễn ra (file key=value; không có = mọi thứ ổn).
fails=0 tunnel_at=0 apps_done=0 last_action=0 alerted=0 acted=0 limit_alert_at=0
# shellcheck disable=SC1090
[ -f "$STATE" ] && . "$STATE"
save() {
  printf 'fails=%s\ntunnel_at=%s\napps_done=%s\nlast_action=%s\nalerted=%s\nacted=%s\nlimit_alert_at=%s\n' \
    "$fails" "$tunnel_at" "$apps_done" "$last_action" "$alerted" "$acted" "$limit_alert_at" >"$STATE.tmp" && mv -f "$STATE.tmp" "$STATE"
}

# Container của project sob theo service (regex), chỉ container đang chạy trừ khi $2=all.
containers() {
  local flag=""
  [ "${2:-}" = all ] && flag="-a"
  docker ps $flag --filter label=com.docker.compose.project=sob --format '{{.Names}} {{.Label "com.docker.compose.service"}}' 2>/dev/null \
    | awk -v re="^($1)\$" '$2 ~ re { print $1 }'
}

# Báo chủ site: ghi log, thêm một thư vào mail_outbox (API gửi như mọi thư khác; API chết thì thư chờ tới khi API lên).
alert() {
  local subject="[steelreed watchdog] $1" body="$2" to db html
  log "ALERT $1 | $(printf '%s' "$body" | tr '\n' ' ')"
  to=${WATCHDOG_EMAIL:-$(grep -E '^ADMIN_NOTIFY_EMAIL=.' "$SOB_DIR/.env" 2>/dev/null | tail -1 | cut -d= -f2-)}
  to=${to:-contact@steelreed.com}
  db=$(containers db | head -1)
  [ -n "$db" ] || { log "alert not queued: db container not running"; return; }
  html="<pre>$(printf '%s' "$body" | sed -e 's/&/\&amp;/g' -e 's/</\&lt;/g' -e 's/>/\&gt;/g')</pre>"
  # Giá trị đi qua biến psql (:'x' tự trích dẫn), không ghép chuỗi SQL.
  printf '%s\n' "insert into mail_outbox (kind, recipient, subject, html_body, text_body) values ('watchdog_alert', :'to', :'subject', :'html', :'body');" \
    | docker exec -i "$db" psql -q -v ON_ERROR_STOP=1 -U backend -d backend \
        -v to="$to" -v subject="$subject" -v html="$html" -v body="$body" >/dev/null 2>&1 \
    || log "alert not queued: insert into mail_outbox failed"
}

# Restart có giới hạn: tối đa MAX_RESTARTS_PER_HOUR lần mỗi giờ (mọi container cộng lại).
restart() {
  local recent
  recent=$(awk -v since=$((NOW - 3600)) '$1 > since' "$RESTARTS" 2>/dev/null | wc -l | tr -d ' ')
  if [ "$recent" -ge "$MAX_RESTARTS_PER_HOUR" ]; then
    log "restart of $1 skipped: $recent restarts in the last hour"
    if [ $((NOW - limit_alert_at)) -ge 3600 ]; then
      limit_alert_at=$NOW
      alert "restart limit reached, site still down" "$SITE has been failing for $fails min. Wanted to restart $1 but $recent restarts already happened in the last hour. Needs a human."
    fi
    return 1
  fi
  awk -v since=$((NOW - 3600)) '$1 > since' "$RESTARTS" 2>/dev/null >"$RESTARTS.tmp"; echo "$NOW $1" >>"$RESTARTS.tmp"; mv -f "$RESTARTS.tmp" "$RESTARTS"
  if docker restart -t 20 "$1" >/dev/null 2>&1; then log "restarted $1"; else log "restart of $1 failed"; fi
  acted=1 last_action=$NOW
}

probe() { # in ra mã HTTP, 000 khi không trả lời
  curl -sS -o /dev/null -w '%{http_code}' --max-time 10 -A "$UA" -H 'Cache-Control: no-cache' "$1" 2>/dev/null || true
}

# Query đổi mỗi phút để không trúng bản HTML Cloudflare đang cache.
home=$(probe "$SITE/?watchdog=$NOW"); health=$(probe "$SITE/api/actuator/health")
bad() { case "$1" in 5??|000|"") return 0 ;; *) return 1 ;; esac; }

if ! bad "$home" && ! bad "$health"; then
  if [ "$fails" -gt 0 ]; then
    log "ok again after $fails failed checks (home=$home health=$health)"
    if [ "$acted" = 1 ] || [ "$alerted" = 1 ]; then
      alert "recovered" "$SITE is answering again after $fails failed checks (one per minute). Actions taken: see ~/sob/watchdog.log."
    fi
  fi
  rm -f "$STATE"
  exit 0
fi

fails=$((fails + 1))
log "check failed #$fails (home=$home health=$health)"

if [ "$fails" -lt "$FAILS_BEFORE_TUNNEL" ]; then save; exit 0; fi

# Một vòng ra tay đã xong mà vẫn hỏng lâu: cho phép vòng mới (giới hạn restart vẫn áp).
if [ "$apps_done" = 1 ] && [ $((NOW - last_action)) -ge "$NEW_ROUND_AFTER" ]; then tunnel_at=0 apps_done=0; fi

if [ "$tunnel_at" = 0 ]; then
  tunnel=$(containers tunnel all | head -1)
  if [ -z "$tunnel" ]; then
    log "no tunnel container in project sob"
  else
    restart "$tunnel"
  fi
  tunnel_at=$NOW last_action=$NOW
  save; exit 0
fi

if [ "$apps_done" = 1 ] || [ $((NOW - tunnel_at)) -lt "$APP_CHECK_AFTER" ]; then save; exit 0; fi

if [ -e "$LOCK" ]; then
  started=$(head -c 20 "$LOCK" 2>/dev/null | tr -cd '0-9')
  if [ -n "$started" ] && [ $((NOW - started)) -lt "$DEPLOY_LOCK_MAX_AGE" ]; then
    log "deploy in progress: not touching app containers"
    save; exit 0
  fi
  log "ignoring stale deploy lock"
fi

# Kiểm trong mạng docker, không qua Cloudflare. Chỉ container đang chạy (màu đang nghỉ của blue-green thì đang dừng, không đụng).
check() { docker exec "$1" sh -c "wget -q -T 8 -O- '$2'" 2>/dev/null | grep -q "${3:-}"; }
report="" healthy=1
for spec in "api|api-blue|api-green http://127.0.0.1:8080/api/actuator/health UP" \
            "web|web-blue|web-green http://127.0.0.1:3000/ " \
            "traefik http://127.0.0.1:8081/ping OK"; do
  # shellcheck disable=SC2086
  set -- $spec
  names=$(containers "$1")
  if [ -z "$names" ]; then
    [ "$1" = traefik ] || { report="$report
- no running container for $1"; healthy=0; }
    continue
  fi
  for c in $names; do
    if check "$c" "$2" "${3:-}"; then
      report="$report
- $c healthy"
    else
      healthy=0
      report="$report
- $c unhealthy, restarting"
      restart "$c" || report="$report (skipped: restart limit)"
    fi
  done
done
apps_done=1 last_action=$NOW alerted=1
save
if [ "$healthy" = 1 ]; then
  alert "site down, containers look healthy" "$SITE failing for $fails min (home=$home health=$health). Tunnel restarted $(( (NOW - tunnel_at) / 60 )) min ago, did not help. Inside the network:$report
Check the Cloudflare tunnel / DNS / dashboard."
else
  alert "site down, restarted app containers" "$SITE failing for $fails min (home=$home health=$health). Tunnel restart did not help. Inside the network:$report"
fi
