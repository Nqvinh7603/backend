---
status: hidden
title: "Backup và restore PostgreSQL: làm sao chắc là khôi phục được"
description: "Có cron pg_dump mỗi đêm chưa có nghĩa là khôi phục được. Bài đi từ việc restore thử bản dump tối nay, sửa lại script backup, đẩy một bản ra ngoài server, tới lúc cần quay về đúng một phút trước sự cố bằng base backup và WAL."
date: 2026-12-11
area: devops-tooling
level: mid
access: pro
kind: practice
series: backend-advanced
tags: [postgresql, backup, restore, operations]
---

:::summary
Bản backup nào chưa restore thử thì chưa biết có dùng được không. Database nhỏ và chịu mất tới một ngày thì `pg_dump -Fc` mỗi đêm là đủ, miễn có một bản nằm ngoài server. Không chịu mất quá vài phút thì cần base backup cộng với WAL được lưu liên tục.
:::

Ba giờ chiều, một dev chạy `DELETE` quên `WHERE` trên bảng đơn hàng. Bản dump gần nhất là lúc 2 giờ sáng, tức là mất 13 giờ đơn. Người trực mở file ra: 0 byte. Đĩa đầy từ ba tuần trước, cron vẫn chạy và không ai nhận được cảnh báo.

## Kiểm tra bản dump PostgreSQL bằng pg_restore

**Bản dump chỉ đáng tin sau khi bạn đã restore thử ở máy khác và kiểm tra dữ liệu.**

```bash
createdb -h localhost -U postgres shop_restore
pg_restore -h localhost -U postgres -d shop_restore --jobs 4 --no-owner shop_2026-12-11_0200.dump
psql -U postgres -d shop_restore -c "select count(*), max(created_at) from orders;"
# count | max  ->  182340 | 2026-12-11 01:59:47   khớp với giờ dump
```

- Không báo lỗi vẫn chưa đủ: số dòng phải gần với production, bản ghi mới nhất phải sát giờ dump.
- Bấm giờ từ lúc bắt đầu tải file, rồi so với RTO, thời gian khôi phục tối đa chấp nhận được.
- Mỗi tháng làm lại, với bản nằm ngoài server. Server hỏng hẳn thì bạn chỉ còn bản đó.

## Sửa script cron pg_dump và đẩy bản sao lên S3

**Script backup phải dừng khi có lỗi, chặn file rỗng và đưa một bản ra ngoài server.**

```bash
TS=$(date +%F_%H%M)
pg_dump -h localhost -U backup -Fc -f "/backup/shop_$TS.dump" shop  # -Fc: nén, restore chọn lọc được
test -s "/backup/shop_$TS.dump" || { echo "dump rỗng"; exit 1; }   # chặn file 0 byte
aws s3 cp "/backup/shop_$TS.dump" "s3://acme-db-backup/shop/"       # bản ngoài server
```

- `set -euo pipefail` ở đầu file: lệnh nào hỏng thì script dừng ở đó.
- `-Fc`: restore được nhiều luồng và lấy riêng được một bảng.
- File này không có role và mật khẩu của user. Muốn giữ thì chạy thêm `pg_dumpall --globals-only`.

Quy tắc 3-2-1: ba bản dữ liệu tính cả bản đang chạy, trên hai loại nơi lưu, một bản ở tài khoản AWS hoặc vùng khác. User backup chỉ được ghi, không được xoá.

Hãy báo động khi bản mới nhất trên S3 quá một ngày tuổi. Cron ngừng chạy thì script không có lỗi nào để báo.

## Khôi phục về một thời điểm (PITR) bằng base backup và WAL

**Có base backup và WAL lưu liên tục, bạn khôi phục được tới đúng một phút trước lệnh `DELETE`.**

Postgres ghi mọi thay đổi vào WAL trước khi ghi vào bảng. Phát lại WAL trên base backup, bản chép nguyên cả cụm, gọi là point-in-time recovery (PITR).

```bash
pg_basebackup -h localhost -U replicator -D /backup/base -Ft -z -X stream -P   # base backup cho PITR
```

```mermaid
flowchart TD
  DB["PostgreSQL production"] -->|"pg_dump -Fc, mỗi đêm"| L["File dump trên server"]
  DB -->|"WAL liên tục"| W["Kho WAL"]
  L --> S["Bản sao ngoài máy: S3"]
  S --> R["Tập restore hằng tháng"]
  W --> R
```

1. Lấy base backup bằng lệnh trên.
2. Bật `archive_mode`, viết `archive_command` để đẩy WAL ra kho ngoài. Đặt `archive_timeout`, vì giờ vắng file WAL rất lâu mới đầy.
3. Khi có sự cố, giải nén base backup ở máy khác, đặt `restore_command` và `recovery_target_time`, tạo `recovery.signal` rồi khởi động.
4. Chép các dòng bị xoá về. Đừng phát lại đè lên production, đơn hàng sau 14:59 sẽ mất theo.

Bên kinh doanh quyết định RPO, lượng dữ liệu tối đa chấp nhận mất tính theo thời gian. Từ đó chọn cách:

| Tình huống | Nên dùng |
| --- | --- |
| Dưới vài chục GB, mất một ngày vẫn chịu được | `pg_dump`, đơn giản |
| Dump chạy nhiều giờ, hoặc không được mất một giờ dữ liệu | PITR bằng pgBackRest hoặc WAL-G, vì tự viết script dễ sót |
| RDS | Automated backup, quay lại tới khoảng 5 phút trước, ra một instance mới |

Có PITR vẫn nên giữ bản dump hằng tuần, tiện hơn khi lên version Postgres mới hay lấy lại một bảng.

## Bài tập

### Bài 1: Duyệt cron backup AI viết

AI nói: "backup hằng đêm, giữ 7 ngày, an toàn". Bạn thấy bao nhiêu chỗ hỏng?

```bash
0 2 * * * pg_dump shop | gzip > /var/backups/shop.sql.gz && find /var/backups -mtime +7 -delete
```

::::deep[Lời giải Bài 1]
- `pg_dump` lỗi thì `gzip` vẫn kết thúc bình thường, vì không có `pipefail`. Kết quả là một file gzip 20 byte và cron coi như xong việc.
- Đêm nào cũng ghi vào cùng một tên file, bản mới đè bản cũ. Bạn có đúng một bản, không có bảy.
- `find` xoá mọi thứ cũ hơn 7 ngày trong `/var/backups`, kể cả file của chương trình khác để ở đó.
- Backup nằm chung server với database. Hỏng đĩa là mất cả hai.
- File là SQL thường, không phải `-Fc`, nên không restore song song được và khó lấy riêng một bảng.
- Không có cảnh báo, và chưa ai restore thử lần nào.
::::

Server chạy bằng Docker Compose thì đọc tiếp [Docker Compose cho production trên một VPS](https://steelreed.com/posts/docker-compose-production-mot-vps/), phần backup ở trên ghép vào đó được.

## Từ vựng tiếng Anh

| Term | Phát âm | Nghĩa | Ví dụ câu tiếng Anh dùng trong phỏng vấn |
| --- | --- | --- | --- |
| restore drill | /rɪˈstɔːr drɪl/ | buổi tập khôi phục | "We run a restore drill every month and record the time." |
| point-in-time recovery | /pɔɪnt ɪn taɪm rɪˈkʌv.ɚ.i/ | khôi phục về một thời điểm | "With WAL archiving we can do point-in-time recovery." |
| recovery point objective | /rɪˈkʌv.ɚ.i pɔɪnt əbˈdʒek.tɪv/ | dữ liệu mất tối đa | "Our RPO is five minutes." |
| recovery time objective | /rɪˈkʌv.ɚ.i taɪm əbˈdʒek.tɪv/ | thời gian chết tối đa | "Our RTO is one hour, and the last drill took forty minutes." |
| off-site copy | /ˌɑːfˈsaɪt ˈkɑː.pi/ | bản sao ngoài server | "One copy always lives off-site in another account." |
