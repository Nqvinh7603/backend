---
title: Sao lưu và khôi phục
goal: Mỗi đêm có một bản sao của database ở nơi khác, và bạn đã tự tay khôi phục được từ nó.
minutes: 40
---

Tối thứ sáu, bạn vào database trên server xoá một khoản chi thử, và gõ `DELETE` quên `WHERE`. Mọi khoản chi Lan ghi trong ba tháng bị xoá hết. Code còn trên GitHub, image còn trên GHCR (kho chứa image của GitHub). Còn dữ liệu của Lan chỉ có đúng một bản, trong volume trên server, và bản đó vừa bị xoá.

Muốn lấy lại được, bạn cần một bản chép để ở nơi khác, gọi là bản sao lưu (backup), và phải biết đưa dữ liệu từ bản đó trở lại database, gọi là khôi phục (restore).

## Sao lưu PostgreSQL ra file bằng pg_dump

PostgreSQL có sẵn chương trình `pg_dump`, đọc cả database rồi ghi ra một file. Ta đặt lệnh đó trong một script. Trong dự án, tạo `scripts/backup.sh`:

```bash file="scripts/backup.sh"
#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/.."

COMPOSE=(docker compose -f "${COMPOSE_FILE_NAME:-compose.prod.yaml}")
FILE="backups/expenses-$(date +%Y-%m-%d-%H%M%S).dump"

umask 077 # the backup holds everything, so only this user may read it
mkdir -p backups

# -Fc is the custom format: compressed, and pg_restore can check it and pick parts of it.
# Write to a temporary name first, so a file that ends in .dump is always complete.
"${COMPOSE[@]}" exec -T db pg_dump -U expenses -Fc expenses > "$FILE.part"
mv "$FILE.part" "$FILE"

find backups -name 'expenses-*.dump' -mtime +14 -delete
echo "Saved $FILE ($(wc -c < "$FILE" | tr -d ' ') bytes)"
```

`set -euo pipefail` làm script dừng ngay khi một lệnh lỗi, không chạy tiếp các lệnh sau. `cd "$(dirname "$0")/.."` chuyển về thư mục chứa `scripts`, dù bạn gọi script từ thư mục nào. Dòng `find` xoá bản cũ hơn khoảng 14 ngày.

Trong lúc `pg_dump` chạy, người dùng vẫn ghi dữ liệu được mà bản sao vẫn nhất quán, vì `pg_dump` đọc mọi bảng trong một transaction và chỉ thấy dữ liệu lúc nó bắt đầu. Nếu chép thẳng thư mục của volume khi database đang chạy, mỗi file thuộc một thời điểm khác nhau, và PostgreSQL có thể không mở được.

## Khôi phục database bằng pg_restore

Đã có file sao lưu, giờ viết script đưa dữ liệu từ file đó vào một database, `scripts/restore.sh`:

```bash file="scripts/restore.sh"
#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/.."

FILE="${1:?Usage: scripts/restore.sh FILE [DATABASE]}"
DATABASE="${2:-expenses_restore}"
COMPOSE=(docker compose -f "${COMPOSE_FILE_NAME:-compose.prod.yaml}")

psql_in() { "${COMPOSE[@]}" exec -T db psql -U expenses -d "$1" -v ON_ERROR_STOP=1 -Atc "$2"; }

if [ "$(psql_in postgres "select count(*) from pg_database where datname = '$DATABASE'")" = 0 ]; then
  psql_in postgres "create database \"$DATABASE\"" > /dev/null
fi

# Never write over data that is already there.
if [ "$(psql_in "$DATABASE" "select count(*) from pg_tables where schemaname = 'public'")" != 0 ]; then
  echo "The database $DATABASE already has tables. Nothing was changed." >&2
  exit 1
fi

# --single-transaction: everything comes back, or nothing does.
"${COMPOSE[@]}" exec -T db pg_restore -U expenses -d "$DATABASE" --single-transaction --exit-on-error < "$FILE"

echo "Restored $FILE into $DATABASE"
for table in app_user category expense; do
  echo "$table: $(psql_in "$DATABASE" "select count(*) from $table") rows"
done
```

`$1` là tham số thứ nhất bạn gõ sau tên script (tên file), `$2` là tham số thứ hai (tên database). Nếu bạn không ghi tên database, script khôi phục vào một database mới tên `expenses_restore` và không đụng tới dữ liệu đang chạy. Nếu database đã có bảng, script dừng.

## Chạy sao lưu tự động mỗi đêm bằng cron

Đánh dấu trong Git rằng hai file này có quyền thực thi:

```bash
git add scripts
git update-index --chmod=+x scripts/backup.sh scripts/restore.sh
```

Trong job `deploy` của `ci.yml`, thêm `scripts` vào dòng chép file, rồi commit và merge:

```yaml file=".github/workflows/ci.yml"
        run: scp -r compose.prod.yaml Caddyfile scripts "$SSH_TARGET:expenses/"
```

Lên server, vào `~/expenses`, chạy tay một lần:

```bash
scripts/backup.sh
```

```text
Saved backups/expenses-2026-12-27-215707.dump (9769 bytes)
```

Script chạy đúng rồi thì đặt lịch bằng cron, chương trình chạy lệnh theo giờ trên Linux. Gõ `crontab -e`, thêm vào cuối:

```text
0 3 * * * cd /home/deploy/expenses && scripts/backup.sh >> backups/backup.log 2>&1
```

Năm ô đầu là phút, giờ, ngày, tháng, thứ, dấu `*` nghĩa là "mọi". Dòng này chạy script lúc 3 giờ sáng mỗi ngày theo giờ của server, thường là UTC, tức 10 giờ sáng ở Việt Nam. Phần `>>` ghi kết quả vào `backup.log`.

Đêm nào database tắt thì `pg_dump` lỗi, mà dấu `>` đã kịp tạo ra một file rỗng. Vì vậy script ghi vào tên `.part` trước: file rỗng đó không bao giờ mang đuôi `.dump`. Script không gửi thông báo khi lỗi, nên thỉnh thoảng bạn phải tự kiểm tra ngày của bản mới nhất.

Sao lưu mỗi đêm nghĩa là có thể mất gần một ngày dữ liệu. Mức đó chấp nhận được với sổ chi tiêu, còn với ngân hàng thì không.

## Chép bản sao lưu ra ngoài server bằng scp

Nếu server hỏng, các bản sao lưu nằm trên đó cũng mất. Từ máy của bạn, chép cả thư mục về:

```bash
scp -r deploy@203.0.113.10:expenses/backups .
```

Trong đó có email và mọi khoản chi của người dùng, đừng để ở repo hay thư mục chia sẻ. `.gitignore` phải có dòng `backups/`.

Sơ đồ dưới đây là toàn bộ quá trình. Bước `pg_restore` hay bị bỏ qua, mà chưa khôi phục thử thì chưa biết file có dùng được không. Bạn sẽ làm bước đó trong phần Tự làm:

```mermaid
flowchart LR
    A["Database expenses"] -->|"pg_dump"| B["File .dump trên server"]
    B -->|"scp"| C["Bản ở nơi khác"]
    B -->|"pg_restore"| D["Database expenses_restore"]
    D --> E["Đếm dòng, so"]
```

## Tự làm

Diễn tập một lần, trên server:

1. Khôi phục bản mới nhất, thay tên file cho đúng:

```bash
scripts/restore.sh backups/expenses-2026-12-27-215707.dump
```

```text
Restored backups/expenses-2026-12-27-215707.dump into expenses_restore
app_user: 1 rows
category: 1 rows
expense: 3 rows
```

2. Đếm ở database thật rồi so. Khớp là đúng, trừ những gì mới ghi sau lúc sao lưu:

```bash
docker compose -f compose.prod.yaml exec db psql -U expenses -d expenses -c "select count(*) from expense"
```

3. Chạy lại lệnh khôi phục. Nó phải từ chối: `already has tables. Nothing was changed.`
4. Xoá database diễn tập, đọc kỹ tên trước khi nhấn Enter:

```bash
docker compose -f compose.prod.yaml exec db psql -U expenses -d postgres -c "drop database expenses_restore"
```

Sáng hôm sau, `backups` phải có thêm một file mới.

## Tự kiểm tra

::::deep[Đã có volume thì vì sao vẫn cần sao lưu?]
Volume chỉ giữ trạng thái hiện tại. Xoá nhầm, hỏng ổ đĩa hay `down -v` thì nó mất theo. Bản sao lưu giữ trạng thái của hôm qua, ở một chỗ khác.
::::

::::deep[Vì sao script khôi phục từ chối database đã có bảng?]
Khi cần khôi phục, bạn thường đang vội và dễ gõ nhầm tên database. Bị từ chối thì chỉ phải gõ lại lệnh, còn ghi đè nhầm thì mất dữ liệu đang có.
::::

::::deep[Server cháy, bạn có bản sao trên laptop. Các bước dựng lại là gì?]
Thuê server mới, chép file Compose và `.env` (bạn phải cất riêng một bản), chỉ bật `db`, khôi phục vào database `expenses`, rồi bật cả app. Cuối cùng trỏ DNS sang IP mới.
::::

## Khi phỏng vấn hỏi

:::interview[Bạn sao lưu database của dự án thế nào, và làm sao biết nó dùng được?]{level=junior}
**Mỗi đêm cron chạy `pg_dump` ra một file nén, giữ 14 ngày và có một bản nằm ngoài server. Em biết nó dùng được vì đã khôi phục thử vào một database khác rồi so số dòng.**

`pg_dump` đọc trong một transaction nên dữ liệu nhất quán dù app vẫn chạy. Sao lưu mỗi đêm thì có thể mất gần một ngày, dự án này chịu được.
:::
