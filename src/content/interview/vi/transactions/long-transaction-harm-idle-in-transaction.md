---
title: "Vì sao transaction dài gây hại? \"Idle in transaction\" và autocommit liên quan thế nào?"
level: mid
access: pro
order: 160
tags: [long-transaction, autocommit, connection-pool]
posts: [transaction-gay-hai-va-cach-tim, transaction-ben-trong-mvcc-undo-log, orm-va-jpa]
related: [mvcc-read-view-innodb-postgresql, long-transaction-incident-timeouts, transactional-propagation-requires-new-nested]
---

## Trả lời ngắn

Transaction dài giữ khoá lâu làm người khác chờ, giữ connection làm cạn pool, và ghim snapshot MVCC cũ khiến undo (InnoDB) hay dead tuple (PostgreSQL) không dọn được. Ngay cả transaction chỉ có SELECT cũng gây hại kiểu thứ ba. "Idle in transaction" là session đã `BEGIN` nhưng không chạy câu nào, thường do app quên commit hoặc làm việc khác (gọi API, xử lý file) giữa chừng. Autocommit mặc định bật: mỗi câu là một transaction; tắt nó (như JDBC trong Spring) thì phải chắc chắn có commit/rollback.

## Giải thích sâu

Ba loại tác hại:

- Khoá: UPDATE đầu transaction giữ khoá dòng tới khi commit; một transaction treo 5 phút có thể chặn hàng trăm request.
- Connection: HikariCP mặc định 10 connection. Nếu mỗi transaction giữ connection 1 giây vì gọi API ngoài, pool chỉ phục vụ ~10 request/giây. Pool nhỏ phục vụ nhiều request nhờ mỗi request giữ connection vài ms (10 connection × 5 ms ≈ 2.000 request/giây).
- MVCC: InnoDB history list length tăng, undo phình, SELECT chậm vì phải đi qua chuỗi phiên bản dài; PostgreSQL autovacuum không dọn được, bảng bloat, nguy cơ wraparound.

Điều tra history list length tăng liên tục: `SHOW ENGINE INNODB STATUS` (mục TRANSACTIONS), rồi `information_schema.innodb_trx` sắp theo `trx_started` để tìm transaction già nhất, nối với `processlist`/`performance_schema` để biết host, user, câu SQL cuối. Trên PostgreSQL: `pg_stat_activity` với `state = 'idle in transaction'` và `xact_start` cũ.

Phòng ngừa: transaction chỉ bao các câu SQL, I/O ngoài làm trước hoặc sau; `idle_in_transaction_session_timeout` (PG), `wait_timeout` (MySQL); cảnh báo khi transaction quá N giây; tắt OSIV.

## Mẹo trả lời / Câu hỏi nối tiếp

- Hỏi tiếp: replica có bị ảnh hưởng không? Có: query dài trên replica PG với `hot_standby_feedback` cũng chặn VACUUM trên primary.
- Ý Senior: đo `maxLifetime`, `leakDetectionThreshold` của HikariCP để bắt connection bị giữ quá lâu.
- **Hiểu lầm thường gặp:** transaction chỉ đọc thì vô hại. Nó vẫn ghim snapshot và giữ connection.
