---
title: "Vì sao transaction dài gây hại? \"Idle in transaction\" và autocommit liên quan thế nào?"
level: mid
access: pro
order: 420
subtopic: spring-transactional
tags: [long-transaction, autocommit, connection-pool]
posts: [transaction-gay-hai-va-cach-tim, transaction-ben-trong-mvcc-undo-log, orm-va-jpa]
related: [mvcc-read-view-innodb-postgresql, long-transaction-incident-timeouts, transactional-propagation-requires-new-nested]
---

## Trả lời ngắn

Transaction dài gây ba loại hại: **giữ khoá lâu** làm người khác chờ, **giữ connection** làm cạn pool, và **ghim snapshot MVCC cũ** khiến undo (InnoDB) hay dead tuple (PostgreSQL) không dọn được. Transaction chỉ có SELECT vẫn gây hại kiểu thứ ba. **"Idle in transaction"** là session đã `BEGIN` nhưng không chạy câu nào, thường do app quên commit hoặc làm việc khác giữa chừng.

## 1. Ba loại hại cụ thể?

- **Khoá**: UPDATE đầu transaction giữ khoá dòng tới khi commit; treo 5 phút có thể chặn hàng trăm request.
- **Connection**: HikariCP mặc định 10 connection. Mỗi transaction giữ 1 giây vì gọi API ngoài thì pool chỉ phục vụ **~10 request/giây**; giữ 5 ms thì **~2.000 request/giây**.
- **MVCC**: InnoDB history list length tăng, undo phình, SELECT chậm vì đi qua chuỗi phiên bản dài; PostgreSQL autovacuum không dọn được, bảng bloat, nguy cơ wraparound.

## 2. Autocommit liên quan gì?

- **Autocommit bật** (mặc định của DB): mỗi câu là một transaction.
- **Tắt autocommit** (JDBC trong Spring làm vậy khi có `@Transactional`): mọi câu nằm trong một transaction tới khi commit/rollback. Quên kết thúc là **idle in transaction**.

## 3. Tìm transaction gây hại thế nào?

- **MySQL**: `SHOW ENGINE INNODB STATUS` (mục TRANSACTIONS); `information_schema.innodb_trx` sắp theo `trx_started`, nối với `processlist`/`performance_schema` để biết host, user, câu SQL cuối.
- **PostgreSQL**: `pg_stat_activity` với `state = 'idle in transaction'` và `xact_start` cũ.

## 4. Phòng ngừa?

- Transaction **chỉ bao các câu SQL**; I/O ngoài làm trước hoặc sau.
- Timeout: `idle_in_transaction_session_timeout` (PostgreSQL), `wait_timeout` (MySQL).
- Cảnh báo khi transaction quá N giây; tắt OSIV.

## Tóm tắt

- Transaction dài: giữ khoá, giữ connection, ghim snapshot.
- SELECT-only vẫn ghim snapshot.
- Idle in transaction: đã BEGIN, không làm gì, chưa kết thúc.
- Giữ transaction ngắn, đặt timeout, có cảnh báo.

## Câu hỏi nối tiếp

- **Replica có bị ảnh hưởng?** Có: query dài trên replica PostgreSQL bật `hot_standby_feedback` cũng chặn VACUUM trên primary.
- **Bắt connection bị giữ quá lâu?** HikariCP `leakDetectionThreshold`, kèm theo dõi `maxLifetime`.
- **Gọi API ngoài trong `@Transactional` thì sao?** Tách ra: gọi trước, hoặc ghi outbox rồi gọi sau commit.
- **Bẫy:** "Transaction chỉ đọc thì vô hại." Nó vẫn ghim snapshot và giữ connection.
