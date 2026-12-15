---
status: hidden
title: "Backup và restore PostgreSQL: làm sao chắc là khôi phục được"
description: "Backup PostgreSQL bằng pg_dump hay pg_basebackup cộng WAL để khôi phục về một thời điểm, quy tắc 3-2-1, RPO và RTO nói bằng lời thường, và buổi tập restore định kỳ để biết chắc backup dùng được."
date: 2026-12-11
area: devops-tooling
level: mid
access: pro
kind: practice
series: backend-advanced
tags: [postgresql, backup, restore, operations]
---

:::summary
```mermaid
flowchart TD
  DB["PostgreSQL production"] -->|"pg_dump -Fc, mỗi đêm"| L["File dump trên server"]
  DB -->|"WAL liên tục"| W["Kho WAL"]
  L --> S["Bản sao ngoài máy: S3"]
  S --> R["Tập restore hằng tháng"]
  W --> R
```

- **Backup chưa restore thử thì chưa phải backup**: chỉ là file hy vọng dùng được.
- **`pg_dump -Fc`** chép dữ liệu một database ra một file; restore bằng `pg_restore`, mất phần dữ liệu ghi sau lúc dump.
- **`pg_basebackup` + WAL** (nhật ký ghi của Postgres) cho **PITR**: khôi phục về đúng một phút trước sự cố.
- **3-2-1**: 3 bản, trên 2 loại nơi lưu, 1 bản ở ngoài server (S3 tài khoản khác hoặc vùng khác).
- Đo hai số: **RPO** (mất tối đa bao nhiêu dữ liệu) và **RTO** (mất bao lâu để chạy lại).

**Đọc tiếp nếu:** server của bạn có cron `pg_dump` chạy mỗi đêm nhưng chưa ai từng restore thử.
:::

## 1. Vấn đề

Một dev chạy nhầm `DELETE` không có `WHERE` lúc 15 giờ. Bản dump gần nhất là 2 giờ sáng: mất 13 giờ đơn hàng. Tệ hơn, restore thử thì file dump 0 byte từ 3 tuần trước vì đĩa đầy.

## 2. Ý chính

Backup giống bánh xe dự phòng: có trong cốp chưa đủ, phải biết nó còn hơi và mình biết thay. Chọn cách backup theo hai câu hỏi: **mất bao nhiêu dữ liệu thì chấp nhận được** (RPO) và **bao lâu phải chạy lại** (RTO).

| Cách | Chép gì | RPO | Hợp khi |
| --- | --- | --- | --- |
| `pg_dump -Fc` | dữ liệu một DB, dạng logic | tới lần dump gần nhất (vd 24 giờ) | DB < vài chục GB, chuyển version, lấy lại một bảng |
| `pg_basebackup` + lưu WAL | cả cụm, dạng file vật lý | vài phút | DB lớn, cần PITR |
| RDS automated backup | snapshot + log, AWS lo | khoảng 5 phút | đã dùng RDS |

Ngoài ra có **pgBackRest** hoặc **WAL-G**: lo sẵn base backup, nén, đẩy WAL lên S3 và dọn bản cũ; nên dùng thay vì tự viết script cho PITR.

### 2.1 Restore drill (tập khôi phục) gồm gì?

- Mỗi tháng lấy bản backup **từ nơi lưu ngoài server**, restore lên một máy hoặc container trống.
- Kiểm bằng số: đếm dòng vài bảng chính, xem bản ghi mới nhất có thời gian đúng không.
- Ghi lại thời gian restore: đó là **RTO thật**, không phải RTO trên giấy.

### 2.2 Khi nào dùng pg_dump?

| Dùng khi | Không dùng khi |
| --- | --- |
| DB nhỏ, chấp nhận mất tới một ngày | không được mất quá vài phút dữ liệu |
| cần chuyển sang version Postgres khác | DB hàng trăm GB, dump chạy nhiều giờ |
| cần lấy lại một bảng bị xoá nhầm | cần quay về đúng 14:59 |

## 3. Backup và restore thử bằng pg_dump

```bash
TS=$(date +%F_%H%M)
pg_dump -h localhost -U backup -Fc -f "/backup/shop_$TS.dump" shop  # -Fc: nén, restore chọn lọc được
test -s "/backup/shop_$TS.dump" || { echo "dump rỗng"; exit 1; }   # chặn file 0 byte
aws s3 cp "/backup/shop_$TS.dump" "s3://acme-db-backup/shop/"       # bản ngoài server
# --- buổi tập restore, trên máy khác ---
createdb -h localhost -U postgres shop_restore
pg_restore -h localhost -U postgres -d shop_restore --jobs 4 --no-owner shop_2026-12-11_0200.dump
psql -U postgres -d shop_restore -c "select count(*), max(created_at) from orders;"
# count | max  ->  182340 | 2026-12-11 01:59:47   khớp với giờ dump
pg_basebackup -h localhost -U replicator -D /backup/base -Ft -z -X stream -P   # base backup cho PITR
```

Nền tảng khác: MySQL dùng `mysqldump --single-transaction` và binlog cho PITR; trên RDS chọn "Restore to point in time", tạo ra instance mới.

## 4. Làm việc với AI

**Giao cho AI:** viết script backup có kiểm lỗi, policy xoá bản cũ trên S3, câu lệnh kiểm số liệu sau restore.

**Tự kiểm:**

- [ ] Script có `set -euo pipefail` và kiểm file dump khác rỗng.
- [ ] Có bản nằm **ngoài server**, và user backup không xoá được bản đó.
- [ ] Có cảnh báo khi backup không chạy hoặc lỗi, không chỉ khi thành công.
- [ ] Đã restore thử ít nhất một lần, có ghi thời gian.

## 5. Bài tập

### Bài 1: Duyệt cron backup AI viết

AI nói: "backup hằng đêm, giữ 7 ngày, an toàn".

```bash
0 2 * * * pg_dump shop | gzip > /var/backups/shop.sql.gz && find /var/backups -mtime +7 -delete
```

::::deep[Lời giải Bài 1]
- Không có `pipefail`: `pg_dump` lỗi mà `gzip` vẫn thành công, ra file gzip gần rỗng, không ai biết.
- Cùng tên file mỗi đêm: bản mới **đè** bản cũ, nên thực tế chỉ có 1 bản, không phải 7.
- Chỉ nằm trên chính server: server hỏng đĩa là mất cả DB lẫn backup; cần đẩy lên S3.
- Dạng SQL thường, không `-Fc`: không restore song song, khó lấy riêng một bảng.
- Không cảnh báo khi lỗi và chưa ai restore thử.
::::

## Tóm tắt

- Chưa restore thử thì chưa có backup.
- `pg_dump -Fc` cho DB nhỏ; `pg_basebackup` + WAL cho PITR.
- 3-2-1: ba bản, hai loại nơi lưu, một bản ngoài server.
- RPO là dữ liệu mất, RTO là thời gian chết; đo RTO bằng buổi tập restore.

Đọc thêm: [Docker Compose cho production trên một VPS](/posts/docker-compose-production-mot-vps).

## Từ vựng tiếng Anh

| Term | Phát âm | Nghĩa | Ví dụ câu tiếng Anh dùng trong phỏng vấn |
| --- | --- | --- | --- |
| restore drill | /rɪˈstɔːr drɪl/ | buổi tập khôi phục | "We run a restore drill every month and record the time." |
| point-in-time recovery | /pɔɪnt ɪn taɪm rɪˈkʌv.ɚ.i/ | khôi phục về một thời điểm | "With WAL archiving we can do point-in-time recovery." |
| recovery point objective | /rɪˈkʌv.ɚ.i pɔɪnt əbˈdʒek.tɪv/ | dữ liệu mất tối đa | "Our RPO is five minutes." |
| recovery time objective | /rɪˈkʌv.ɚ.i taɪm əbˈdʒek.tɪv/ | thời gian chết tối đa | "The drill showed our real RTO is forty minutes." |
| off-site copy | /ˌɑːfˈsaɪt ˈkɑː.pi/ | bản sao ngoài server | "One copy always lives off-site in another account." |

---

Ghi chép tự tổng hợp từ tài liệu chính thức và kinh nghiệm thực tế.
