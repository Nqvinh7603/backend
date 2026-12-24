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

**`pg_dump`** xuất **logic** một database tại một thời điểm. **`pg_basebackup`** chép **vật lý** cả cluster; cộng **WAL archive** (nhật ký thay đổi) thì về được **bất kỳ giây nào** (PITR).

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

## 1. pg_dump dùng thế nào cho đúng?

Giống chụp ảnh căn phòng: thấy đúng lúc chụp, không thấy chuyện sau đó.

```bash
pg_dump -Fc -d shop -f shop.dump        # định dạng custom, nén
pg_restore -d shop_new -j 4 shop.dump   # 4 luồng song song
pg_dumpall --globals-only > roles.sql   # role và quyền, dump không có
```

## 2. PITR chạy thế nào?

- Bật `archive_mode = on`, `archive_command` đẩy từng file WAL lên S3.
- Định kỳ `pg_basebackup -D /backup -Ft -z -X stream`.
- Khôi phục: giải nén base backup, đặt `restore_command` và `recovery_target_time = '... 10:41:00'`, tạo file `recovery.signal`, khởi động. Tới mốc, Postgres mặc định tạm dừng (`pause`) cho bạn kiểm dữ liệu; đặt `recovery_target_action = 'promote'` để mở ghi.

## 3. Trên RDS thì sao?

- Automated backup đã gồm snapshot + log, PITR tới 35 ngày.
- Restore luôn tạo **instance mới**; đổi endpoint app sang đó.
- Vẫn nên `pg_dump` sang tài khoản khác cho bản 3-2-1.

## Câu hỏi nối tiếp

- **Đo RPO?** Bằng khoảng cách giữa hai file WAL được archive; đặt `archive_timeout` (ví dụ 60 giây).
- **Lỗ hổng trong chuỗi WAL?** Không phát lại qua được; cảnh báo khi `archive_command` lỗi (`pg_stat_archiver`).
- **PITR đè lên production luôn?** Không: khôi phục ra instance riêng, lấy phần bị xoá chép về. Đưa cả production về 10:41 là mất mọi ghi hợp lệ sau đó.
- **Bẫy:** chép thư mục data bằng `cp` khi Postgres đang chạy, được bản hỏng.
