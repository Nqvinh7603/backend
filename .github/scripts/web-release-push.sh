#!/usr/bin/env bash
# Đẩy cây runtime của web (đúng /app của image cũ) lên prod bằng rsync: <remote>:<tên>/ trong ~/sob/web-releases
# (infra/README.md "Web: chế độ rsync"). Khoá SSH trên prod bị giới hạn bằng rrsync vào đúng thư mục đó: đường dẫn tương
# đối với thư mục release, "/" đầu = gốc thư mục release, không có "..", không có shell.
#
#   WEB_RELEASE_SSH=admin@host RSYNC_RSH="ssh -i <key> -p <port> -o BatchMode=yes" web-release-push.sh <cây> <tên>
#
# Ba lượt, bản cũ trên prod làm nền (tối đa 3 bản mới nhất theo tên) nên chỉ phần đổi đi qua mạng:
#   1. mọi thứ trừ apps/web/.next (trừ .next/static): --link-dest, file không đổi được hard-link (không tốn ổ).
#   2. apps/web/.next (trừ static): --copy-dest, file không đổi được CHÉP tại chỗ trên prod. Không hard-link vì Next ghi đè
#      cache ISR trong .next/server lúc chạy (ghi tại chỗ, cùng inode): hard-link sẽ làm bản cũ (bản rollback) đổi theo.
#   3. file RELEASE (tên, sha, thời điểm): ghi cuối cùng, có nó mới là release tải đủ (infra/web-release.sh check).
# mtime trong cây đã lấy theo nội dung (.github/scripts/stable-mtimes.mjs) nên rsync so size + mtime là đủ.
set -euo pipefail

tree=${1:?usage: web-release-push.sh <tree> <name>}
name=${2:?usage: web-release-push.sh <tree> <name>}
remote=${WEB_RELEASE_SSH:?WEB_RELEASE_SSH (user@host) missing}
: "${RSYNC_RSH:?RSYNC_RSH (ssh command) missing}"
export RSYNC_RSH

[[ $name =~ ^[0-9]{14}-[0-9a-f]{7,40}$ ]] || { echo "::error::bad release name: $name" >&2; exit 2; }
[ -f "$tree/apps/web/server.js" ] || { echo "::error::$tree/apps/web/server.js missing" >&2; exit 2; }
[ -d "$tree/apps/web/.next/static" ] || { echo "::error::$tree/apps/web/.next/static missing" >&2; exit 2; }

stats() { grep -E '^(Number of regular files transferred|Total transferred file size|Literal data|Total bytes sent)' || true; }

# Release đang có trên prod (lượt đọc qua rrsync), mới nhất trước.
listing=$(rsync --list-only "$remote:")
mapfile -t basis < <(awk '$1 ~ /^d/ { print $NF }' <<<"$listing" \
  | grep -E '^[0-9]{14}-[0-9a-f]{7,40}$' | grep -vxF "$name" | sort -r | head -n 3 || true)
echo "basis on prod: ${basis[*]:-(none, full upload)}"

link=() copy=()
for b in "${basis[@]}"; do
  link+=("--link-dest=/$b")
  copy+=("--copy-dest=/$b/apps/web/.next")
done

echo "== 1/3 runtime tree except apps/web/.next (hard-linked to previous release)"
rsync -a --compress --stats "${link[@]}" \
  --filter='+ /apps/web/.next/static/' --filter='- /apps/web/.next/*' --exclude=/RELEASE \
  "$tree/" "$remote:$name/" | stats

echo "== 2/3 apps/web/.next except static (copied from previous release on prod, never hard-linked)"
rsync -a --compress --stats "${copy[@]}" --exclude=/static/ \
  "$tree/apps/web/.next/" "$remote:$name/apps/web/.next/" | stats

echo "== 3/3 RELEASE marker"
marker=$(mktemp -d)
trap 'rm -rf "$marker"' EXIT
printf 'name=%s\nsha=%s\nbuilt_at=%s\n' "$name" "${GITHUB_SHA:-unknown}" "$(date -u +%Y-%m-%dT%H:%M:%SZ)" > "$marker/RELEASE"
chmod 644 "$marker/RELEASE"
rsync -a "$marker/RELEASE" "$remote:$name/RELEASE"
echo "web release $name uploaded"
