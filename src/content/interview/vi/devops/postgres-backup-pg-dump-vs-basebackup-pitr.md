---
status: hidden
title: "Backup PostgreSQL: pg_dump khác pg_basebackup thế nào, và khôi phục về đúng 10:41 trước khi lỡ xoá dữ liệu (PITR) ra sao?"
level: senior
access: max
order: 1740
subtopic: db-ops
tags: [postgresql, backup, pitr, wal, disaster-recovery]
posts: [backup-restore-postgresql-khoi-phuc-duoc]
related: [backup-3-2-1-restore-drill, mysql-vs-postgresql-ops-view, aws-rds-multi-az-vs-read-replica]
quiz:
  question: "10:42 có người chạy nhầm `DELETE` không có `WHERE`. Chỉ có `pg_dump` lúc 02:00. Bạn mất gì, và cần gì để không mất?"
  options:
    - "Không mất gì: `pg_dump` tự ghi lại thay đổi sau giờ dump"
    - "Mất mọi thay đổi từ 02:00; cần base backup + WAL archive để về 10:41"
    - "Mất mọi thay đổi từ 02:00; chỉ cần chạy `pg_dump` mỗi giờ là hết lo"
    - "Chỉ mất bảng bị xoá; các bảng khác tự lấy từ WAL"
  answer: 1
  why: "`pg_dump` là ảnh chụp một thời điểm. Muốn về đúng 10:41 cần base backup cộng chuỗi WAL liên tục, rồi phát lại WAL tới `recovery_target_time`. Dump mỗi giờ vẫn mất tới một giờ."
  wrong:
    - "`pg_dump` là ảnh chụp tại lúc chạy. Thay đổi sau 02:00 không nằm trong file dump."
    - "Dump mỗi giờ vẫn mất tới một giờ dữ liệu, và không về được đúng 10:41."
    - "WAL không được archive thì không có gì để phát lại. Bảng bị xoá chỉ lấy lại được bản 02:00 từ dump."
---

## Trả lời ngắn

`pg_dump` xuất logic một database tại một thời điểm. `pg_basebackup` chép vật lý cả cluster; thêm WAL archive (nhật ký thay đổi) thì về được đúng 10:41 (PITR).

| | `pg_dump` | `pg_basebackup` + WAL |
| --- | --- | --- |
| Phạm vi | một DB, chọn được bảng | cả cluster |
| Về đúng giờ | không | có (PITR) |
| Khác major version | được | không |
| DB vài trăm GB | restore chậm | nhanh hơn nhiều |

**3 ý phải nói:**

1. Dump là ảnh chụp; PITR cần WAL liên tục.
2. Dump dùng để chuyển version, lấy lẻ bảng.
3. Production lớn dùng pgBackRest hoặc WAL-G.

## 1. Giới hạn của `pg_dump` khi khôi phục

`DELETE` thiếu `WHERE` lúc 10:42 xoá sạch `orders`, dump gần nhất chụp lúc 02:00. Restore thì mất mọi đơn từ 02:00 tới 10:42. Dump mỗi giờ vẫn mất tới một giờ.

Dump hợp khi cần lấy lẻ một bảng hoặc chuyển sang major version khác:

```bash
pg_dump -Fc -d shop -f shop.dump        # định dạng custom, nén
pg_restore -d shop_new -j 4 shop.dump   # 4 luồng song song
pg_dumpall --globals-only > roles.sql   # role và tablespace, dump không có
```

## 2. Khôi phục về 10:41 bằng PITR

Phải bật từ trước: `archive_mode = on`, `archive_command` đẩy từng file WAL lên S3, định kỳ chạy `pg_basebackup -D /backup -Ft -z -X stream`. Lúc cần thì dựng một instance riêng:

1. Giải nén base backup chụp trước 10:41.
2. Đặt `restore_command` và `recovery_target_time = '... 10:41:00'`.
3. Tạo file `recovery.signal` rồi khởi động.

Tới mốc, Postgres tạm dừng để kiểm dữ liệu. Muốn mở ghi luôn thì đặt `recovery_target_action = 'promote'`.

## 3. Backup tự động trên RDS

Automated backup đã gồm snapshot và log, PITR tới 35 ngày. Mỗi lần restore ra một instance mới, app phải đổi endpoint. Vẫn nên `pg_dump` sang AWS account khác.

## Câu hỏi nối tiếp

- **Đo RPO thế nào?** Bằng khoảng cách giữa hai file WAL được archive; đặt `archive_timeout` (ví dụ 60 giây).
- **Chuỗi WAL thủng một file thì sao?** Không phát lại tiếp được. Cảnh báo khi `failed_count` trong `pg_stat_archiver` tăng.
- **Chạy PITR đè lên production được không?** Đừng, mọi ghi hợp lệ sau 10:41 sẽ mất. Chép phần bị xoá về.
- **Bẫy:** Dùng `cp` chép thư mục data khi Postgres đang chạy thì được bản hỏng, tới lúc restore mới biết.
