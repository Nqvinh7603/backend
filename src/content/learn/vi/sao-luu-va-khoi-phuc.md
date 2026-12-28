---
title: Sao lưu và khôi phục
goal: Mỗi đêm có một bản sao của database ở nơi khác, và bạn đã tự tay khôi phục được từ nó.
minutes: 40
---

Code của bạn nằm trên GitHub, image nằm trên GHCR. Khoản chi của người dùng thì chỉ có một bản, trong volume trên server. Một lệnh `DELETE` quên `WHERE`, một ổ đĩa hỏng, một lần gõ `down -v`, là mất.

## Nói dễ hiểu

**Sao lưu** (backup) là một bản chép dữ liệu ở một thời điểm, cất riêng ra. **Khôi phục** (restore) là dựng lại dữ liệu từ bản chép đó.

Volume không phải là bản sao lưu. Nó giữ dữ liệu qua những lần thay container, nhưng xoá nhầm một dòng thì volume cũng mất dòng đó.

Hai câu cần trả lời trước:

- Mất tối đa bao nhiêu dữ liệu thì chịu được? Sao lưu mỗi đêm nghĩa là có thể mất gần một ngày.
- Bao lâu thì phải chạy lại được?

## Viết thử

**Bước 1: script sao lưu.** Trong dự án, tạo `scripts/backup.sh`:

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

- `set -euo pipefail`: một lệnh hỏng thì dừng ngay, không chạy tiếp như không có gì.
- `cd "$(dirname "$0")/.."`: đứng ở thư mục chứa `scripts`, dù ai gọi từ đâu.
- `pg_dump`: chương trình của PostgreSQL, đọc cả database và ghi ra một file. `-T` là không cần màn hình.
- `find … -delete`: xoá bản cũ hơn khoảng 14 ngày.

**Bước 2: script khôi phục**, `scripts/restore.sh`:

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

`$1` là chữ thứ nhất bạn gõ sau tên script, `$2` là chữ thứ hai. Không ghi database nào thì nó khôi phục vào một database **mới** tên `expenses_restore`. Dữ liệu đang chạy không bị đụng tới.

**Bước 3: đưa lên server.** Cho Git biết hai file này được chạy:

```bash
git add scripts
git update-index --chmod=+x scripts/backup.sh scripts/restore.sh
```

Trong job `deploy` của `ci.yml`, thêm `scripts` vào dòng chép file, rồi commit và merge:

```yaml file=".github/workflows/ci.yml"
        run: scp -r compose.prod.yaml Caddyfile scripts "$SSH_TARGET:expenses/"
```

**Bước 4: chạy tay một lần** trên server, trong `~/expenses`:

```bash
scripts/backup.sh
```

```text
Saved backups/expenses-2026-12-27-215707.dump (9769 bytes)
```

**Bước 5: hẹn giờ.** **cron** là chương trình có sẵn trên Linux, chạy lệnh theo lịch. Gõ `crontab -e`, thêm vào cuối:

```text
0 3 * * * cd /home/deploy/expenses && scripts/backup.sh >> backups/backup.log 2>&1
```

Năm ô đầu là phút, giờ, ngày, tháng, thứ. Dấu `*` là "mọi". Vậy là 3 giờ sáng mỗi ngày, theo giờ của server, thường là UTC, tức 10 giờ sáng ở Việt Nam. Phần `>>` ghi kết quả vào `backup.log`.

**Bước 6: mang một bản ra khỏi server.** Server mất thì bản sao trên đó mất theo. Từ máy bạn, lấy cả thư mục về:

```bash
scp -r deploy@203.0.113.10:expenses/backups .
```

## Bên trong máy

```mermaid
flowchart LR
    A["Database expenses"] -->|"pg_dump"| B["File .dump trên server"]
    B -->|"scp"| C["Bản ở nơi khác"]
    B -->|"pg_restore"| D["Database expenses_restore"]
    D --> E["Đếm dòng, so"]
```

`pg_dump` chạy vài phút trên database lớn, và trong lúc đó người dùng vẫn ghi. Vì sao bản sao không bị nửa cũ nửa mới? Nó đọc mọi bảng trong **một transaction**, và nhìn dữ liệu như lúc nó bắt đầu. Khoản chi ghi sau đó sẽ có ở bản của đêm mai.

Vì sao không chép thẳng thư mục của volume? PostgreSQL đang ghi vào nhiều file ở đó. Chép lúc nó chạy thì mỗi file ở một thời điểm, ghép lại có thể không mở được.

## Chỗ hay sai

**Chưa từng khôi phục.** File có đó không có nghĩa là dùng được. Bản sao lưu chưa khôi phục thử thì mới là hy vọng.

**Sao lưu hỏng mà không ai hay.** Database tắt lúc 3 giờ sáng thì `pg_dump` lỗi, nhưng dấu `>` đã tạo sẵn file rỗng. Script ghi vào tên `.part` trước, nên file rỗng đó không mang đuôi `.dump`. Bạn vẫn phải xem ngày của bản mới nhất.

**Để bản sao hớ hênh.** Trong đó có email và mọi khoản chi. Đừng cất vào repo hay thư mục chia sẻ. `.gitignore` phải có dòng `backups/`.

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
Lúc cần khôi phục là lúc đang hoảng, dễ gõ nhầm tên. Từ chối thì cùng lắm mất thêm một phút, còn ghi đè thì mất dữ liệu đang có.
::::

::::deep[Server cháy, bạn có bản sao trên laptop. Các bước dựng lại là gì?]
Thuê server mới, chép file Compose và `.env` (bạn phải cất riêng một bản), chỉ bật `db`, khôi phục vào database `expenses`, rồi bật cả app. Cuối cùng trỏ DNS sang IP mới.
::::

## Khi phỏng vấn hỏi

:::interview[Bạn sao lưu database của dự án thế nào, và làm sao biết nó dùng được?]{level=junior}
**Mỗi đêm cron chạy `pg_dump` ra một file nén, giữ 14 ngày và có một bản nằm ngoài server. Em biết nó dùng được vì đã khôi phục thử vào một database khác rồi so số dòng.**

`pg_dump` đọc trong một transaction nên dữ liệu nhất quán dù app vẫn chạy. Sao lưu mỗi đêm thì có thể mất gần một ngày, dự án này chịu được.
:::
