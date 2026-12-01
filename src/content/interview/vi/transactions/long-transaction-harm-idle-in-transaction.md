---
title: "Vì sao transaction dài gây hại? \"Idle in transaction\" và autocommit liên quan thế nào?"
level: mid
access: pro
order: 420
subtopic: spring-transactional
tags: [long-transaction, autocommit, connection-pool]
posts: [transaction-gay-hai-va-cach-tim, transaction-ben-trong-mvcc-undo-log, orm-va-jpa]
related: [mvcc-read-view-innodb-postgresql, long-transaction-incident-timeouts, transactional-propagation-requires-new-nested]
quiz:
  question: "Pool 10 connection, mỗi transaction giữ connection 1 giây vì gọi HTTP bên trong. Service xử lý tối đa cỡ bao nhiêu request/giây?"
  options:
    - "Khoảng 1.000, vì DB chạy câu SQL chỉ vài ms"
    - "Khoảng 10, vì connection bị giữ suốt 1 giây"
    - "Khoảng 100, nếu chuyển sang virtual thread"
    - "Không giới hạn, connection rảnh trong lúc chờ HTTP"
  answer: 1
  why: "Throughput ≈ số connection / thời gian giữ = 10 / 1 giây. Trong lúc gọi HTTP, connection vẫn bị transaction giữ, nên SQL nhanh hay virtual thread đều không giúp; hãy đưa I/O ra ngoài transaction."
---

## Trả lời ngắn

Transaction dài gây ba loại hại: **giữ khoá lâu**, **giữ connection** làm cạn pool, và **ghim snapshot MVCC cũ** khiến undo hay dead tuple không dọn được. **"Idle in transaction"** là session đã `BEGIN` nhưng không chạy câu nào, thường do app quên commit hoặc làm việc khác giữa chừng.

```mermaid
flowchart TD
  L["Transaction dài<br/>hoặc idle in transaction"] --> K["Giữ khoá dòng<br/>request khác chờ"]
  L --> C["Giữ connection<br/>cạn pool"]
  L --> S["Ghim snapshot MVCC<br/>undo, dead tuple phình"]
```

**3 ý phải nói:**

1. Ba hại: **khoá**, **connection** (pool 10, mỗi transaction giữ 1 giây thì chỉ ~10 request/giây), **snapshot**; transaction **chỉ có SELECT vẫn ghim snapshot**.
2. **Idle in transaction**: autocommit tắt (như khi có `@Transactional`), đã `BEGIN` mà không làm gì và chưa kết thúc; tìm qua `pg_stat_activity` hoặc `innodb_trx`.
3. Transaction **chỉ bao câu SQL**, I/O ngoài làm trước hoặc sau; đặt **`idle_in_transaction_session_timeout`**, cảnh báo transaction quá N giây, tắt OSIV.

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

## Câu hỏi nối tiếp

- **Replica có bị ảnh hưởng?** Có: query dài trên replica PostgreSQL bật `hot_standby_feedback` cũng chặn VACUUM trên primary.
- **Bắt connection bị giữ quá lâu?** HikariCP `leakDetectionThreshold`, kèm theo dõi `maxLifetime`.
- **Gọi API ngoài trong `@Transactional` thì sao?** Tách ra: gọi trước, hoặc ghi outbox rồi gọi sau commit.
- **Bẫy:** "Transaction chỉ đọc thì vô hại." Nó vẫn ghim snapshot và giữ connection.
