#!/usr/bin/env bash
# Thư mục release của web ở chế độ rsync (infra/README.md "Web: chế độ rsync"). Chạy trên máy prod (job deploy hoặc tay).
#
#   infra/web-release.sh check <tên>     release đã tải đủ (có file RELEASE, CI ghi cuối cùng) và có apps/web/server.js.
#   infra/web-release.sh list            liệt kê release, đánh dấu bản đang dùng.
#   infra/web-release.sh prune [giữ=5]   xoá release cũ: giữ <giữ> bản mới nhất (theo tên = thời điểm build) và MỌI bản đang
#                                        được dùng (WEB_RELEASE trong ~/sob/.env, mount của container web-blue/web-green kể
#                                        cả đã dừng: màu nghỉ là bản rollback).
#
# Tên release: <yyyymmddHHMMSS UTC>-<sha>, do job web đặt. Thư mục: WEB_RELEASES_DIR (mặc định ~/sob/web-releases).
set -euo pipefail

DIR=${WEB_RELEASES_DIR:-$HOME/sob/web-releases}
ENV_FILE=${SOB_ENV:-$HOME/sob/.env}
PROJECT=${SOB_PROJECT:-sob}
NAME_RE='^[0-9]{14}-[0-9a-f]{7,40}$'

fail() { echo "::error::$*" >&2; exit 1; }

releases() { find "$DIR" -mindepth 1 -maxdepth 1 -type d -printf '%f\n' 2>/dev/null | grep -E "$NAME_RE" | sort || true; }

# Release đang được dùng: theo .env và theo bind mount của mọi container web của project (kể cả đã dừng).
in_use() {
  [ -f "$ENV_FILE" ] && grep '^WEB_RELEASE=' "$ENV_FILE" | tail -1 | cut -d= -f2- || true
  local ids
  ids=$(docker ps -aq --filter "label=com.docker.compose.project=$PROJECT" 2>/dev/null || true)
  [ -n "$ids" ] || return 0
  # shellcheck disable=SC2086 # nhiều id
  docker inspect -f '{{range .Mounts}}{{.Source}}{{"\n"}}{{end}}' $ids 2>/dev/null \
    | sed -n "s#^$DIR/\([^/]*\)\$#\1#p" || true
}

cmd=${1:-}
case $cmd in
  check)
    name=${2:?release name}
    [[ $name =~ $NAME_RE ]] || fail "bad release name: $name"
    [ -f "$DIR/$name/RELEASE" ] || fail "release $name is incomplete or missing (no $DIR/$name/RELEASE)"
    [ -f "$DIR/$name/apps/web/server.js" ] || fail "release $name has no apps/web/server.js"
    echo "release $name OK ($(du -sh "$DIR/$name" | cut -f1))" ;;
  list)
    used=$(in_use | sort -u)
    releases | while read -r r; do
      if grep -qxF "$r" <<<"$used"; then echo "$r  (in use)"; else echo "$r"; fi
    done ;;
  prune)
    keep=${2:-5}
    [[ $keep =~ ^[0-9]+$ ]] && [ "$keep" -ge 2 ] || fail "keep must be >= 2"
    used=$(in_use | sort -u)
    all=$(releases)
    recent=$(tail -n "$keep" <<<"$all")
    while read -r r; do
      [ -n "$r" ] || continue
      grep -qxF "$r" <<<"$recent" && continue
      grep -qxF "$r" <<<"$used" && continue
      rm -rf "${DIR:?}/$r" && echo "pruned web release $r"
    done <<<"$all"
    df -h "$DIR" | tail -1 ;;
  *) sed -n '2,10p' "$0"; exit 2 ;;
esac
