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

PostgreSQL tốn một process cho mỗi kết nối và cần vacuum dọn dòng cũ. MySQL dùng thread và dọn bằng purge.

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

## 1. Kết nối: PostgreSQL dùng process, MySQL dùng thread

Mười pod, mỗi pod một pool 20, tổng là 200 kết nối, vượt mức mặc định của cả hai DB. Với PostgreSQL đó là 200 process trên máy DB, mỗi process giữ bộ nhớ riêng, nên giảm pool phía app hoặc đặt PgBouncer ở giữa để nhiều client dùng chung.

MySQL mở 200 thread trong cùng một process, nhẹ hơn nhưng mỗi thread vẫn tốn buffer riêng.

## 2. Dọn dòng cũ: autovacuum và purge

Mỗi UPDATE trong PostgreSQL ghi một bản dòng mới, bản cũ (dead tuple) nằm lại trong bảng chờ autovacuum. Dọn không kịp thì bảng phình, tốn thêm đĩa. Xem `n_dead_tup` và `last_autovacuum` trong `pg_stat_user_tables`.

MySQL sửa tại chỗ và để bản cũ trong undo log, xem `History list length` trong `SHOW ENGINE INNODB STATUS`.

Thủ phạm ở cả hai thường là transaction mở quá lâu. Đặt cảnh báo khi nó quá vài phút.

## 3. Backup logic và replication

Backup dạng logic dùng `pg_dump` hoặc `mysqldump --single-transaction`. Thiếu cờ đó, dump MySQL có thể lệch giữa các bảng. Để có replica, PostgreSQL thường stream WAL nên replica phải cùng bản major, còn MySQL gửi binlog.

## Câu hỏi nối tiếp

- **Isolation mặc định?** PostgreSQL là Read Committed, MySQL là Repeatable Read.
- **Vacuum bị chặn lâu thì sao?** Transaction ID cạn dần. Sát ngưỡng khoảng 2 tỷ, PostgreSQL ngừng nhận ghi. Theo dõi `age(datfrozenxid)`.
- **Bẫy:** Gặp "too many connections" mà nâng `max_connections` lên 2000 thì hết lỗi này tới hết RAM. Dùng pool.
