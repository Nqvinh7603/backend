#!/usr/bin/env bash
# Kiểm infra/watchdog.sh với curl/docker giả (không cần Docker, không gọi mạng). Chạy: infra/test-watchdog.sh
set -u
here=$(cd "$(dirname "$0")" && pwd)
tmp=$(mktemp -d); trap 'rm -rf "$tmp"' EXIT
stub=$tmp/stub; mkdir -p "$stub/bin"
pass=0 failn=0

# curl giả: in mã trong $stub/code (mặc định 200), ghi lại tham số.
cat >"$stub/bin/curl" <<'EOF'
#!/usr/bin/env bash
echo "$*" >>"$STUB/curl.log"
cat "$STUB/code" 2>/dev/null || printf 200
EOF
# docker giả: ps in $stub/ps (chạy) / $stub/ps_all (-a); exec kiểm $stub/sick (tên container hỏng); psql ghi thư.
cat >"$stub/bin/docker" <<'EOF'
#!/usr/bin/env bash
echo "$*" >>"$STUB/docker.log"
case "$1" in
  ps) if [ "$2" = -a ]; then cat "$STUB/ps_all"; else cat "$STUB/ps"; fi
      for a in "$@"; do [ "$a" = "label=com.docker.compose.project=sob" ] && exit 0; done; echo "UNFILTERED"; exit 0 ;;
  restart) echo "$4" >>"$STUB/restarted" ;;
  exec)
    if [ "$2" = -i ]; then
      to=""; for a in "$@"; do case "$a" in to=*) to=${a#to=} ;; subject=*) s=${a#subject=} ;; esac; done
      cat >/dev/null; echo "$to|$s" >>"$STUB/mail"; exit 0
    fi
    grep -qx "$2" "$STUB/sick" 2>/dev/null && exit 1
    case "$2" in *api*) echo '{"status":"UP"}' ;; *traefik*) echo OK ;; *) echo '<html>' ;; esac ;;
esac
EOF
chmod +x "$stub/bin/"*

reset() {
  rm -rf "$tmp/sob" "$stub"/{code,restarted,mail,sick,curl.log,docker.log}; mkdir -p "$tmp/sob"
  printf 'sob-tunnel-1 tunnel\nsob-web-1 web\nsob-api-1 api\nsob-db-1 db\n' >"$stub/ps"
  cp "$stub/ps" "$stub/ps_all"
  T=1000000
}
run() { # run <mã http> [số phút]
  printf '%s' "$1" >"$stub/code"
  for _ in $(seq 1 "${2:-1}"); do
    T=$((T + 60))
    STUB=$stub SOB_DIR=$tmp/sob WATCHDOG_NOW=$T PATH="$stub/bin:$PATH" bash "$here/watchdog.sh"
  done
}
restarted() { cat "$stub/restarted" 2>/dev/null | tr '\n' ' ' | sed 's/ $//'; }
mails() { [ -f "$stub/mail" ] && wc -l <"$stub/mail" | tr -d ' ' || echo 0; }
expect() { # expect <tên> <thực tế> <mong đợi>
  if [ "$2" = "$3" ]; then pass=$((pass + 1)); echo "ok   $1"; else failn=$((failn + 1)); echo "FAIL $1: got '$2', want '$3'"; fi
}

# Given web/api khoẻ, When mọi lần kiểm trả 200, Then không làm gì, không có state.
reset; run 200 5
expect "healthy: no restart" "$(restarted)" ""
expect "healthy: no state" "$(find "$tmp/sob" -name 'watchdog.state*' | wc -l | tr -d ' ')" "0"
expect "healthy: UA marks the watchdog" "$(grep -c 'SteelReed-watchdog/1 (uptime monitor)' "$stub/curl.log")" "10"
expect "healthy: home URL busts the cache" "$(grep -c '/?watchdog=' "$stub/curl.log")" "5"

# Given 2 lần hỏng rồi ổn, Then chưa restart, không thư.
reset; run 502 2; run 200
expect "2 fails: no restart" "$(restarted)" ""
expect "2 fails: no mail" "$(mails)" "0"

# Given hỏng 3 phút, Then restart tunnel; ổn lại thì báo recovered.
reset; run 502 3
expect "3 fails: tunnel restarted" "$(restarted)" "sob-tunnel-1"
run 200
expect "recovery mail after tunnel restart" "$(cut -d'|' -f2 "$stub/mail")" "[steelreed watchdog] recovered"
expect "mail to default address" "$(cut -d'|' -f1 "$stub/mail")" "contact@steelreed.com"

# Timeout (000) cũng là hỏng; 404 thì không.
reset; run 000 3
expect "timeouts count as failures" "$(restarted)" "sob-tunnel-1"
reset; run 404 5
expect "4xx is not a failure" "$(restarted)" ""

# Given tunnel restart không giúp, When 2 phút sau web hỏng, Then restart đúng web, không đụng api / project khác, báo.
reset; echo sob-web-1 >"$stub/sick"; run 503 4
expect "before 2 min: only tunnel" "$(restarted)" "sob-tunnel-1"
run 503 1
expect "after 2 min: unhealthy web restarted" "$(restarted)" "sob-tunnel-1 sob-web-1"
expect "alert queued" "$(cut -d'|' -f2 "$stub/mail")" "[steelreed watchdog] site down, restarted app containers"
expect "docker ps always filtered by project" "$(grep -c UNFILTERED "$stub/docker.log")" "0"
run 503 5
expect "no repeat inside the round" "$(restarted)" "sob-tunnel-1 sob-web-1"

# Given ADMIN_NOTIFY_EMAIL trong .env, Then thư đi tới đó.
reset; echo 'ADMIN_NOTIFY_EMAIL=ops@example.test' >"$tmp/sob/.env"; run 503 5
expect "recipient from .env" "$(cut -d'|' -f1 "$stub/mail" | sort -u)" "ops@example.test"

# Given job deploy đang chạy (khoá mới), Then không restart app; khoá cũ hơn 30 phút thì bỏ qua khoá.
reset; echo sob-api-1 >"$stub/sick"; echo $((T + 200)) >"$tmp/sob/deploying"; run 502 6
expect "deploy lock: tunnel only" "$(restarted)" "sob-tunnel-1"
expect "deploy lock: logged each minute" "$(grep -c 'deploy in progress' "$tmp/sob/watchdog.log" | tr -d ' ')" "2"
reset; echo sob-api-1 >"$stub/sick"; echo $((T - 3600)) >"$tmp/sob/deploying"; run 502 5
expect "stale lock ignored" "$(restarted)" "sob-tunnel-1 sob-api-1"

# Blue-green: chỉ màu đang chạy được kiểm / restart, traefik cũng được kiểm.
reset
printf 'sob-tunnel-1 tunnel\nsob-traefik-1 traefik\nsob-web-green-1 web-green\nsob-api-blue-1 api-blue\nsob-db-1 db\n' >"$stub/ps"
cp "$stub/ps" "$stub/ps_all"; echo sob-web-green-1 >"$stub/sick"; run 502 5
expect "blue-green: running color restarted" "$(restarted)" "sob-tunnel-1 sob-web-green-1"
expect "blue-green: traefik checked" "$(grep -c 'exec sob-traefik-1' "$stub/docker.log" | tr -d ' ')" "1"

# Giới hạn 3 restart / giờ: hỏng kéo dài, chỉ 3 restart rồi chỉ báo.
reset; echo sob-web-1 >"$stub/sick"; run 502 60
expect "at most 3 restarts per hour" "$(restarted | wc -w | tr -d ' ')" "3"
expect "limit alert sent" "$(grep -c 'restart limit reached' "$stub/mail" | tr -d ' ')" "1"

# Tắt bằng watchdog.off.
reset; touch "$tmp/sob/watchdog.off"; run 502 5
expect "kill switch" "$(restarted)" ""

# Log tự xoay khi quá 256 KB.
reset; head -c 300000 /dev/zero | tr '\0' x >"$tmp/sob/watchdog.log"; run 502
expect "log rotated" "$(find "$tmp/sob" -name 'watchdog.log*' | wc -l | tr -d ' ')" "2"

echo "passed $pass, failed $failn"
[ "$failn" = 0 ]
