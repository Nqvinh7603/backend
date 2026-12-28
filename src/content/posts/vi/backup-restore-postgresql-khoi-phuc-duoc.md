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

Ba giờ chiều, một dev chạy `DELETE` mà quên `WHERE` trên bảng đơn hàng. Bản dump gần nhất là lúc 2 giờ sáng, nghĩa là mất 13 giờ đơn. Mất như vậy là nhiều, nhưng phần lớn dữ liệu vẫn còn cứu được. Rồi người trực mở file dump ra: 0 byte. Đĩa đầy từ ba tuần trước, cron vẫn chạy đều mỗi đêm và không ai nhận được cảnh báo nào.

Nếu server của bạn cũng có một cron như thế, việc đầu tiên là xem bản dump đêm qua có mở được không.

## Kiểm tra bản dump PostgreSQL bằng pg_restore

Lấy file dump về một máy khác, tạo một database trống rồi đổ vào:

```bash
createdb -h localhost -U postgres shop_restore
pg_restore -h localhost -U postgres -d shop_restore --jobs 4 --no-owner shop_2026-12-11_0200.dump
psql -U postgres -d shop_restore -c "select count(*), max(created_at) from orders;"
# count | max  ->  182340 | 2026-12-11 01:59:47   khớp với giờ dump
```

Lệnh chạy hết mà không báo lỗi vẫn chưa đủ, nên mới có câu `select` ở cuối. Số dòng phải gần với production, và bản ghi mới nhất phải sát giờ dump.

Nhớ bấm giờ từ lúc bắt đầu tải file. Sếp hỏi "hỏng thì bao lâu chạy lại được", bạn trả lời bằng con số này. Thời gian khôi phục tối đa chấp nhận được gọi là RTO, và lần đo này cho biết bạn có đạt được RTO hay không. Mỗi tháng làm lại một lần, và nên tập với bản nằm ngoài server, vì khi server hỏng hẳn thì bạn chỉ còn bản đó.

## Sửa script cron pg_dump và đẩy bản sao lên S3

Script backup cần thêm vài dòng ngoài lệnh `pg_dump`:

```bash
TS=$(date +%F_%H%M)
pg_dump -h localhost -U backup -Fc -f "/backup/shop_$TS.dump" shop  # -Fc: nén, restore chọn lọc được
test -s "/backup/shop_$TS.dump" || { echo "dump rỗng"; exit 1; }   # chặn file 0 byte
aws s3 cp "/backup/shop_$TS.dump" "s3://acme-db-backup/shop/"       # bản ngoài server
```

Đặt `set -euo pipefail` ở đầu file để lệnh nào hỏng thì script dừng luôn ở đó. `-Fc` cho ra file nén, restore được nhiều luồng và lấy riêng được một bảng, chẳng hạn đúng bảng `orders` bị xoá nhầm. File này không chứa role và mật khẩu của user, muốn giữ thì chạy thêm `pg_dumpall --globals-only`.

Dòng cuối đưa một bản ra khỏi server. Quy tắc quen thuộc là 3-2-1: ba bản dữ liệu tính cả bản đang chạy, trên hai loại nơi lưu, một bản ở chỗ khác. Chỗ khác nên là bucket ở tài khoản AWS khác hoặc vùng khác, và user chạy backup chỉ được ghi, không được xoá.

Về cảnh báo, chỉ báo khi script lỗi là chưa đủ, vì nếu cron ngừng chạy thì script không chạy và cũng không có lỗi nào để báo. Hãy báo khi bản mới nhất trên S3 đã quá một ngày tuổi.

## Khôi phục về một thời điểm (PITR) bằng base backup và WAL

Dù script chạy hoàn hảo, `pg_dump` mỗi đêm vẫn có thể làm bạn mất gần trọn một ngày dữ liệu, như 13 giờ đơn hàng ở đầu bài. Lượng dữ liệu tối đa chấp nhận mất, tính theo thời gian, gọi là RPO, và bên kinh doanh là người quyết định con số này.

Postgres ghi mọi thay đổi vào WAL trước khi ghi vào bảng. Giữ một bản chép nguyên cả cụm, gọi là base backup, rồi lưu liên tục các file WAL sau đó, bạn phát lại được tới đúng 14:59, một phút trước lệnh `DELETE`. Cách này tên là point-in-time recovery, viết tắt PITR. Base backup lấy bằng:

```bash
pg_basebackup -h localhost -U replicator -D /backup/base -Ft -z -X stream -P   # base backup cho PITR
```

Phần WAL thì bật `archive_mode`, viết `archive_command` để đẩy từng file ra kho ngoài, và đặt `archive_timeout`, vì giờ vắng một file WAL có thể rất lâu mới đầy để được đẩy đi. Lúc khôi phục thì giải nén base backup ở máy khác, đặt `restore_command` và `recovery_target_time`, tạo file `recovery.signal` rồi khởi động. Đừng phát lại đè lên production, mọi đơn hàng sau 14:59 sẽ mất theo. Dựng một bản bên cạnh, lấy các dòng bị xoá rồi chép về.

```mermaid
flowchart TD
  DB["PostgreSQL production"] -->|"pg_dump -Fc, mỗi đêm"| L["File dump trên server"]
  DB -->|"WAL liên tục"| W["Kho WAL"]
  L --> S["Bản sao ngoài máy: S3"]
  S --> R["Tập restore hằng tháng"]
  W --> R
```

Tự viết script cho toàn bộ phần này rất dễ sót, nên dùng pgBackRest hoặc WAL-G, chúng lo sẵn việc nén, đẩy WAL lên S3 và dọn bản cũ. Trên RDS thì automated backup cho quay lại tới khoảng 5 phút trước, bấm "Restore to point in time" là có một instance mới.

Database dưới vài chục GB và mất một ngày vẫn chịu được thì cứ `pg_dump`, đơn giản và ai cũng sửa được. Dump bắt đầu chạy nhiều giờ, hoặc mất một giờ dữ liệu đã là chuyện lớn, thì chuyển sang PITR. Có PITR rồi vẫn nên giữ thêm bản dump hằng tuần, vì muốn chuyển sang version Postgres mới hay lấy lại một bảng thì dump tiện hơn nhiều.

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
