---
status: hidden
title: "Nhìn từ người vận hành, MySQL và PostgreSQL khác nhau ở đâu: kết nối, dọn dữ liệu cũ, backup và nâng cấp?"
level: mid
access: pro
order: 1720
subtopic: db-ops
tags: [postgresql, mysql, operations, database]
posts: [backup-restore-postgresql-khoi-phuc-duoc]
related: [database-users-least-privilege, hikaricp-pool-sizing, aws-rds-multi-az-vs-read-replica]
quiz:
  question: "Bảng PostgreSQL bị UPDATE liên tục, số dòng không đổi nhưng dung lượng đĩa tăng mãi. Nghi ngờ đầu tiên?"
  options:
    - "Binlog của PostgreSQL chưa được xoá"
    - "Index bị hỏng, cần chạy `REINDEX` mỗi ngày"
    - "Đĩa bị phân mảnh, cần chống phân mảnh hệ điều hành"
    - "Autovacuum không theo kịp, dòng cũ (dead tuple) chưa được dọn"
  answer: 3
  why: "PostgreSQL UPDATE tạo bản dòng mới, bản cũ thành dead tuple chờ vacuum dọn. Autovacuum chậm hoặc bị transaction dài chặn thì bảng phình (bloat). Binlog là khái niệm của MySQL."
  wrong:
    - "PostgreSQL không có binlog mà có WAL, và WAL được tái dùng sau checkpoint chứ không phình mãi theo một bảng."
    - "Index hỏng cho kết quả sai hoặc lỗi truy vấn chứ không làm đĩa tăng đều; index có phình thì cũng do dead tuple."
    - "Phân mảnh filesystem không chiếm thêm dung lượng; chỗ bị chiếm là các phiên bản dòng cũ nằm ngay trong file của bảng."
---

## Trả lời ngắn

Khác nhau ở **cách vận hành**: PostgreSQL mỗi kết nối **một process**, cần **vacuum** dọn dòng cũ; MySQL mỗi kết nối **một thread**, dọn bằng **purge**.

| Việc | PostgreSQL | MySQL (InnoDB) |
| --- | --- | --- |
| Kết nối | process, mặc định 100 | thread, mặc định 151 |
| Dọn dòng cũ | autovacuum | purge undo log |
| Backup vật lý | `pg_basebackup` + WAL | XtraBackup + binlog |
| Nâng major | `pg_upgrade` hoặc dump/restore | thường nâng tại chỗ |

**3 ý phải nói:**

1. PostgreSQL cần pool vì kết nối đắt.
2. Theo dõi autovacuum và bloat.
3. Nâng major PostgreSQL phải lên kế hoạch.

## 1. Kết nối khác nhau thế nào?

Giống quán ăn: PostgreSQL mỗi khách một nhân viên riêng (process), MySQL nhiều khách một nhân viên chia việc (thread).

- Process tốn RAM hơn nên PostgreSQL hay đặt **PgBouncer** hoặc pool phía app.
- Cả hai: `max_connections` quá cao thì RAM cạn trước CPU.

## 2. Việc dọn dẹp hằng ngày?

- **PostgreSQL**: xem `pg_stat_user_tables` (cột `n_dead_tup`, `last_autovacuum`); transaction mở lâu chặn vacuum.
- **MySQL**: theo dõi `History list length` trong `SHOW ENGINE INNODB STATUS`; cũng do transaction dài.
- Cả hai: cảnh báo transaction chạy quá vài phút.

## 3. Backup và replication?

| | PostgreSQL | MySQL |
| --- | --- | --- |
| Logic | `pg_dump` | `mysqldump --single-transaction` |
| Replication | stream WAL (vật lý) | binlog (theo dòng), GTID |

## Câu hỏi nối tiếp

- **Isolation mặc định?** PostgreSQL Read Committed, MySQL Repeatable Read.
- **Chọn cái nào cho dự án mới?** Team quen cái nào; cần JSON, extension (PostGIS, pgvector) thì nghiêng PostgreSQL.
- **Vacuum bị chặn lâu thì PostgreSQL gặp gì nặng nhất?** Transaction ID wraparound: sát ngưỡng khoảng 2 tỷ, DB ngừng nhận ghi tới khi vacuum xong. Theo dõi `age(datfrozenxid)`.
- **Bẫy:** tăng `max_connections` lên 2000 để hết lỗi "too many connections"; RAM cạn, nên dùng pool.
