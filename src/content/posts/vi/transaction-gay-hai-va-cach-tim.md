---
title: "Transaction gây hại: quá lớn, chạy lâu, treo giữa chừng, bị bỏ rơi"
description: "Bốn kiểu transaction làm chậm hoặc treo database trong production: triệu chứng, truy vấn để tìm trên MySQL 8.4 và PostgreSQL 16, cách sửa ở code, pool và database, kèm các chi tiết hay nhầm về SET TRANSACTION và autocommit."
date: 2026-11-18
area: database
level: senior
kind: concept
series: backend-advanced
tags: [long-running-transaction, idle-in-transaction, connection-leak, batch-update, lock-wait]
---

> Cụm bài **Transaction và locking chuyên sâu**: [1. Transaction từ bên trong](/posts/transaction-ben-trong-mvcc-undo-log) · **2. Transaction gây hại** · [3. Lock trong InnoDB](/posts/innodb-lock-va-data-locks) · [4. Optimistic, pessimistic và bài đặt vé](/posts/optimistic-va-pessimistic-locking)

[Phần 1](/posts/transaction-ben-trong-mvcc-undo-log) cho thấy transaction mở lâu giữ lock và snapshot: InnoDB không purge được undo log (history list length tăng), PostgreSQL không VACUUM được dead tuple. Phần này lo việc thực tế: **nhận diện, tìm và sửa** các transaction đó, và đặt timeout ở đâu.

:::summary
- Bốn kiểu: **quá lớn**, **chạy lâu**, **treo giữa chừng**, **bị bỏ rơi** (client mất, transaction còn mở).
- Quá lớn: chia lô theo khoá chính, mỗi lô ngắn và chạy lại được an toàn.
- Không gọi HTTP trong `@Transactional`: lock và connection bị giữ suốt lúc gọi.
- Tìm: MySQL `innodb_trx` + processlist `Sleep`; PostgreSQL `state = 'idle in transaction'`.
- Timeout ở mỗi tầng bắt một kiểu lỗi; đặt theo user để không giết job batch.
- Bẫy số 1: connection leak giữ transaction tới 8 giờ (`wait_timeout` của MySQL), pool không thấy.

**Hình dung:** transaction như cầm chìa khoá phòng họp: họp lâu, ra ngoài gọi điện hay quên trả chìa đều bắt người khác đứng chờ.
:::

**Sơ đồ tóm tắt:**

```mermaid
flowchart LR
  A["Transaction gây hại"] --> B["Quá lớn"]
  A --> C["Chạy lâu"]
  A --> D["Treo giữa chừng"]
  A --> E["Bị bỏ rơi"]
  B --> B2["Chia lô theo khoá chính"]
  C --> C2["Tìm gốc: index, N+1, lock"]
  D --> D2["Đưa HTTP ra ngoài"]
  E --> E2["Sửa connection leak"]
  B2 & C2 & D2 & E2 --> F["innodb_trx, pg_stat_activity"]
  F --> G["Timeout mỗi tầng, theo user"]
```

::::sheet
### Vì sao transaction gây hại
Transaction mở lâu giữ **lock** và **snapshot**: người ghi khác phải chờ, InnoDB không purge được undo log, PostgreSQL không VACUUM được dead tuple.

| Kiểu | Đặc điểm |
| --- | --- |
| Quá lớn | Sửa quá nhiều dòng |
| Chạy lâu | BEGIN tới COMMIT quá lâu |
| Treo giữa chừng | Đứng yên giữa các câu |
| Bị bỏ rơi | Client mất, transaction còn mở |

### Transaction quá lớn: chia lô
Một `UPDATE` cả bảng khoá rất nhiều dòng, làm **replica trễ** và rollback lâu. Chia lô theo khoá chính; mỗi lô phải **chạy lại được an toàn**.

```sql
-- lặp tới khi affected rows = 0
UPDATE orders SET status = 'ARCHIVED'
WHERE created_at < '2024-01-01'
  AND status <> 'ARCHIVED'
ORDER BY id
LIMIT 5000;
```

### Chạy lâu và treo giữa chừng
Chạy lâu thường do thiếu index, N+1 hoặc **chờ lock**. Treo giữa chừng: các câu SQL nhanh, nhưng giữa chúng ứng dụng **gọi HTTP**, lock vẫn bị giữ.

```mermaid
flowchart TD
  A["Tx 1: ghi PAYING, commit"] --> B["Gọi cổng thanh toán, ngoài tx"]
  B --> C["Tx 2: ghi kết quả"]
  C --> D["Idempotency key để retry an toàn"]
```

### Bị bỏ rơi: connection leak
Mượn connection, mở transaction, gặp exception mà không đóng: pool mất dấu, MySQL chỉ đóng sau **wait_timeout** mặc định **8 giờ**.

- Tìm (MySQL): `innodb_trx` nối processlist `command = 'Sleep'`
- Tìm (PostgreSQL): `state = 'idle in transaction'`
- Bắt chỗ leak: `leakDetectionThreshold` của HikariCP
- Sửa: try-with-resources hoặc để Spring quản lý

### Timeout ở bốn tầng
Không có một nút duy nhất; mỗi tầng bắt một kiểu lỗi. Đặt **theo user**: thấp cho web app, cao hơn cho job batch.

| Tầng | Công cụ |
| --- | --- |
| Ứng dụng | `@Transactional(timeout = 5)` |
| Pool | `leakDetectionThreshold` (chỉ log) |
| Database | `lock_timeout`, `idle_in_transaction_session_timeout` |
| Giám sát | Tuổi transaction già nhất, HLL |

### Ghi nhớ
- Transaction chỉ có `SELECT` vẫn giữ snapshot, chặn purge và VACUUM.
- `innodb_lock_wait_timeout` mặc định 50 giây, quá dài cho web.
- Kill transaction lớn: InnoDB phải rollback, vẫn giữ lock lâu.
- `SET TRANSACTION` không có `SESSION` chỉ áp transaction kế tiếp.
### Điểm phỏng vấn
- "Idle in transaction" nguy hiểm vì sao? → Không chạy gì nhưng vẫn giữ lock, snapshot.
- Sửa `UPDATE` triệu dòng thế nào? → Chia lô theo khoá chính, mỗi lô idempotent.
- Đặt timeout ở đâu? → Bốn tầng: ứng dụng, pool, database, giám sát.
### Lỗi thường gặp
- Gọi HTTP trong `@Transactional`: cổng treo 30 giây, pool cạn.
- Đặt timeout database thấp cho mọi user, giết job batch hợp lệ.
- Tưởng hai `UPDATE` nguyên tử với nhau khi autocommit đang bật.
::::

## 1. Bốn kiểu transaction gây hại

**Ý chính:** mỗi kiểu có nguyên nhân và cách chữa riêng, nên gọi đúng tên trước khi sửa.

| Kiểu | Đặc điểm | Nguyên nhân thường gặp |
| --- | --- | --- |
| Quá lớn (large) | Sửa quá nhiều dòng | Một câu `UPDATE`/`DELETE` cho cả bảng |
| Chạy lâu (long-running) | Từ `BEGIN` tới `COMMIT` quá lâu | Câu chậm, quá nhiều câu, chờ lock |
| Treo giữa chừng (stalled) | Đứng yên giữa các câu | Gọi HTTP, xử lý nặng trong transaction |
| Bị bỏ rơi (abandoned) | Client đã biến mất, transaction vẫn mở | Connection leak, connection nửa đóng |

Truy vấn trong bài đã chạy thử trên MySQL 8.4.11 và PostgreSQL 16.14 (Docker).

### 1.1. Transaction quá lớn (large)

**Ý chính:** sửa hàng triệu dòng thì khoá nhiều, replica trễ, rollback lâu; hầu như luôn chia lô được.

Ví dụ `UPDATE orders SET status = 'ARCHIVED' WHERE created_at < '2024-01-01'`: khoá rất nhiều dòng (kèm gap lock ở RR), sinh nhiều undo, redo; replica áp cả transaction một lần nên trễ. Hỏi trước: **vì sao** phải nằm trong một transaction? Thường là không cần. Chia lô theo khoá chính:

```sql
-- Lặp từ ứng dụng hoặc job cho tới khi affected rows = 0
UPDATE orders
SET status = 'ARCHIVED'
WHERE created_at < '2024-01-01' AND status <> 'ARCHIVED'
ORDER BY id
LIMIT 5000;
```

Cái giá: mất tính nguyên tử của cả thao tác, nên mỗi lô phải **chạy lại được an toàn** (`status <> 'ARCHIVED'` lo việc đó).

::::deep[Tìm transaction lớn và chia lô trên PostgreSQL]
- Gap lock khoá cả khoảng trống giữa các dòng.
- Tìm: `information_schema.innodb_trx` có `trx_rows_modified` và `trx_rows_locked`; `performance_schema.events_statements_history` cho biết câu nào. PostgreSQL: `pg_stat_activity` cộng `pg_stat_user_tables.n_tup_upd`.
- `UPDATE ... ORDER BY ... LIMIT` là cú pháp MySQL. PostgreSQL viết `WHERE id IN (SELECT id FROM orders WHERE ... ORDER BY id LIMIT 5000)`.
- Mỗi lô vài nghìn dòng, nghỉ ngắn giữa các lô để replica theo kịp. Bài [xoá dữ liệu cũ an toàn](/posts/xoa-du-lieu-cu-an-toan) đi chi tiết mẫu này cho `DELETE`.
::::

### 1.2. Transaction chạy lâu (long-running)

**Ý chính:** do câu chậm (thiếu index), quá nhiều câu (N+1 trong `@Transactional`) hoặc **chờ lock**; tìm gốc trước, rồi đặt giới hạn.

```sql
-- MySQL: transaction mở lâu nhất và nó đang chờ gì
SELECT trx_mysql_thread_id, trx_state,
       TIMESTAMPDIFF(SECOND, trx_started, NOW()) AS age_s,
       trx_rows_locked, trx_rows_modified, trx_query
FROM information_schema.innodb_trx
ORDER BY trx_started
LIMIT 5;

-- Ai đang chặn ai (view của sys schema)
SELECT waiting_query, blocking_pid, blocking_query, wait_age
FROM sys.innodb_lock_waits;
```

Sửa: thêm index, đưa việc không cần nguyên tử ra ngoài, giảm số câu. Giới hạn: `@Transactional(timeout = 5)`, `innodb_lock_wait_timeout` (mặc định 50 giây, quá dài cho web), `lock_timeout` và `statement_timeout` ở PostgreSQL.

### 1.3. Transaction bị treo giữa chừng (stalled)

**Ý chính:** câu SQL nào cũng nhanh, nhưng **giữa các câu** app làm việc khác trong khi lock và read view vẫn bị giữ.

App gọi HTTP, render PDF, chờ người dùng. DB thấy transaction mở mà không chạy gì: MySQL `command = 'Sleep'`, PostgreSQL `state = 'idle in transaction'`.

```java
@Transactional
public void checkout(long orderId) {
    Order order = orders.findByIdForUpdate(orderId);   // khoá dòng order
    PaymentResult r = paymentClient.charge(order);     // gọi HTTP 2 giây, lock vẫn bị giữ
    order.markPaid(r.transactionId());
}
```

:::pitfall[Gọi HTTP bên trong `@Transactional` giữ lock và connection suốt thời gian gọi]{level=mid}
Cổng treo 30 giây thì connection bị giữ 30 giây, pool cạn, cả service đứng; DB chỉ thấy một transaction "idle".

Sửa: transaction ngắn ghi `PAYING`, gọi cổng bên ngoài, transaction ngắn thứ hai ghi kết quả (kèm idempotency key để retry an toàn).
:::

| Cách chữa | Ghi chú |
| --- | --- |
| Gọi ngoài **trước** hoặc **sau** transaction | Transaction chỉ bao phần đọc-ghi DB |
| Transactional outbox ([message broker](/posts/message-broker-va-cach-chon)) | Khi "ghi DB và gửi sự kiện" phải cùng xảy ra |
| `idle_in_transaction_session_timeout` (PostgreSQL) | Lưới an toàn: tự cắt transaction đứng yên |

::::deep[Lưới an toàn ở PostgreSQL và MySQL, kết quả thử]
- Dòng `orders` bị khoá `FOR UPDATE` từ trước khi gọi cổng thanh toán tới lúc commit; cổng chậm 2 giây thì mọi request chạm đơn đó chờ 2 giây.
- Gợi ý chuyển sang READ COMMITTED để bớt gap lock: giảm số lock bị giữ, nhưng không chữa gốc bệnh là transaction đứng chờ.
- Từ PostgreSQL 17 còn có `transaction_timeout` giới hạn tổng thời gian. MySQL không có tham số tương đương; `wait_timeout` (mặc định 8 giờ) chỉ đóng connection rảnh, quá dài để làm lưới an toàn.
- Thử trên PostgreSQL 16: đặt `idle_in_transaction_session_timeout = '2s'`, `BEGIN`, chạy một câu rồi để yên 4 giây:

```text
FATAL:  terminating connection due to idle-in-transaction timeout
```
::::

### 1.4. Transaction bị bỏ rơi (abandoned)

**Ý chính:** client biến mất mà transaction còn mở, thường do connection leak; chữa ở app, timeout DB chỉ là lưới an toàn.

**Connection leak**: mượn connection, mở transaction, gặp exception ở nhánh không đóng. Hiếm hơn: connection nửa đóng, client chết mà TCP chưa báo server.

:::pitfall[Connection bị leak có thể giữ transaction mở tới 8 giờ]{level=senior}
Pool không còn quản lý connection bị leak; MySQL để nó `Sleep` tới `wait_timeout` (mặc định **8 giờ**), suốt lúc đó giữ lock và read view.

Chữa thật: `leakDetectionThreshold` của HikariCP (thấy chỗ leak) và sửa code; hạ `wait_timeout` cho user của app chỉ là lưới an toàn.
:::

Sửa: try-with-resources hoặc để Spring quản lý transaction; bật `leakDetectionThreshold` (ví dụ 30 giây) để HikariCP in stack trace nơi mượn mà chưa trả. Cuối cùng mới `KILL <conn_id>`, vì InnoDB phải rollback toàn bộ.

| Tầng timeout | Bắt được | Giới hạn |
| --- | --- | --- |
| Ứng dụng | Transaction, request quá hạn | Không bắt được leak |
| Pool | Connection mượn quá lâu | Chỉ log |
| Database | Chờ lock, câu chậm, đứng yên | Đặt thấp giết job batch: đặt theo user |
| Giám sát | Mọi kiểu | Chỉ báo, không chặn |

::::deep[Connection leak: điều pool không làm và truy vấn báo cáo trên MySQL 8.4]
- Connection bị leak: không keepalive, không thay theo `maxLifetime`, không rollback; HLL tăng đều. PostgreSQL không có giới hạn mặc định nào trừ khi đặt `idle_in_transaction_session_timeout`.
- Báo cáo: lấy transaction đang mở mà connection đang `Sleep`, kèm câu lệnh cuối để lần ra code.

```sql
SELECT t.trx_mysql_thread_id AS conn_id, p.user, p.host,
       p.time AS idle_s,
       TIMESTAMPDIFF(SECOND, t.trx_started, NOW()) AS trx_age_s,
       t.trx_rows_locked, t.trx_rows_modified,
       s.sql_text AS last_statement
FROM information_schema.innodb_trx t
JOIN information_schema.processlist p ON p.id = t.trx_mysql_thread_id
JOIN performance_schema.threads th ON th.processlist_id = t.trx_mysql_thread_id
LEFT JOIN performance_schema.events_statements_current s ON s.thread_id = th.thread_id
WHERE p.command = 'Sleep'
  AND TIMESTAMPDIFF(SECOND, t.trx_started, NOW()) > 10
ORDER BY t.trx_started;
```

Kết quả thử với một session `UPDATE` rồi để yên:

```text
conn_id | idle_s | trx_age_s | trx_rows_locked | last_statement
    336 |      3 |         3 |               1 | UPDATE account_balance SET balance=balance-1 WHERE account_number=1
```
::::

::::deep[Timeout ở từng tầng: tham số cụ thể và cách đặt theo user]
:::tradeoff[Đặt timeout ở đâu để chặn transaction gây hại]{level=senior}
Không có một nút duy nhất; mỗi tầng chặn một kiểu lỗi.

- **Ứng dụng:** `@Transactional(timeout = ...)` của Spring huỷ transaction quá hạn ở câu lệnh kế tiếp; timeout của HTTP client giới hạn tổng thời gian request. Rẻ, nhưng không bắt được connection bị leak.
- **Pool:** `leakDetectionThreshold` của HikariCP bắt connection mượn quá lâu, chỉ ghi log chứ không tự huỷ. Các tham số khác của pool (`maxLifetime`, `keepaliveTime`, `connectionTimeout`) có ở [Connection pool và HikariCP](/posts/connection-pool-hikaricp).
- **Database:** `innodb_lock_wait_timeout` / `lock_timeout` cho chờ lock; `statement_timeout` (PostgreSQL) hoặc `max_execution_time` (MySQL, chỉ cho `SELECT`) cho từng câu; `idle_in_transaction_session_timeout` (PostgreSQL) cắt transaction đứng yên. Đặt quá thấp thì job batch hợp lệ bị giết, nên đặt theo role/user: thấp cho web app, cao hơn cho job.
- **Giám sát:** cảnh báo theo tuổi transaction già nhất và HLL hoặc số dead tuple. Bắt được mọi kiểu, nhưng chỉ báo chứ không chặn.
:::
::::

## 2. Mấy chi tiết hay bị nhầm

**Ý chính:** `SET TRANSACTION` không có `SESSION` chỉ áp một transaction, autocommit bật mặc định, và transaction không thay được lock.

- **Autocommit bật mặc định** ở MySQL và JDBC: mỗi câu là một transaction. `START TRANSACTION`/`BEGIN` tạm tắt nó tới `COMMIT`/`ROLLBACK`; DDL như `ALTER TABLE` gây **commit ngầm**.
- **Transaction lo nguyên tử và isolation, lock lo thứ tự.** Ở RR vẫn bán âm kho được nếu đọc snapshot rồi ghi theo giá trị đã đọc; xem [phần 3](/posts/innodb-lock-va-data-locks) và [phần 4](/posts/optimistic-va-pessimistic-locking).

::::deep[Phạm vi của SET TRANSACTION trên MySQL, PostgreSQL và với connection pool]
:::pitfall[`SET TRANSACTION ISOLATION LEVEL` không có SESSION chỉ áp dụng cho một transaction]{level=mid}
- **MySQL:** `SET TRANSACTION ISOLATION LEVEL READ COMMITTED` (không từ khoá) chỉ đổi cho **transaction kế tiếp**. `SET SESSION TRANSACTION ...` đổi cho mọi transaction sau đó trong session; `SET GLOBAL ...` đổi cho các session **mới**.
- **PostgreSQL:** `SET TRANSACTION` phải chạy **bên trong** transaction (hoặc viết `BEGIN ISOLATION LEVEL ...`). Cho cả session thì dùng `SET SESSION CHARACTERISTICS AS TRANSACTION ISOLATION LEVEL ...`.
- **Connection pool:** đổi level ở mức session mà không đổi lại sẽ "rò" sang request sau dùng cùng connection. `@Transactional(isolation = ...)` của Spring tự đặt rồi khôi phục level cũ khi transaction kết thúc.
:::

Transaction lo tính nguyên tử và cách một đơn vị công việc nhìn dữ liệu (isolation); lock lo **thứ tự** khi nhiều đơn vị cùng sửa một thứ. DDL gây commit ngầm là hành vi của MySQL.
::::

## Bài tập

### Bài 1: Báo cáo transaction bị bỏ rơi

**Đề:** viết truy vấn liệt kê transaction đang mở mà client không làm gì, đủ thông tin để lần ra code.

::::deep[Lời giải Bài 1: bản PostgreSQL và cách chỉ ra service bị leak]
Truy vấn ở mục 1.4 cho MySQL. Bản PostgreSQL:

```sql
SELECT pid, usename, application_name, client_addr,
       now() - xact_start  AS trx_age,
       now() - state_change AS idle_for,
       left(query, 80)      AS last_statement
FROM pg_stat_activity
WHERE state IN ('idle in transaction', 'idle in transaction (aborted)')
  AND now() - state_change > interval '10 seconds'
ORDER BY xact_start;
```

Đặt `application_name` khác nhau cho từng service (tham số JDBC `ApplicationName` với PostgreSQL, `connectionAttributes` với MySQL) thì báo cáo chỉ thẳng ra service nào leak. Chạy truy vấn định kỳ và đẩy số dòng thành metric để cảnh báo.
::::

### Bài 2: Chia nhỏ một transaction lớn

**Đề (tự đặt thêm):** bảng `orders` 20 triệu dòng, cần chuyển mọi đơn trước 2024 sang `ARCHIVED` mà không làm trễ replica và không khoá bảng.

::::deep[Lời giải Bài 2: vòng lặp chia lô theo khoá chính]
Vòng lặp từ ứng dụng, mỗi lô một transaction ngắn, đi theo khoá chính để mỗi lô chỉ khoá đúng các dòng nó sửa:

```java
long lastId = 0;
while (true) {
    long from = lastId;
    List<Long> ids = jdbc.queryForList(
        "SELECT id FROM orders WHERE id > ? AND created_at < '2024-01-01' AND status <> 'ARCHIVED' ORDER BY id LIMIT 5000",
        Long.class, from);
    if (ids.isEmpty()) break;
    tx.executeWithoutResult(s -> jdbc.update(
        "UPDATE orders SET status = 'ARCHIVED' WHERE id BETWEEN ? AND ? AND created_at < '2024-01-01' AND status <> 'ARCHIVED'",
        ids.getFirst(), ids.getLast()));
    lastId = ids.getLast();
    Thread.sleep(50);   // nhường replica và các request khác
}
```

- Điều kiện được lặp lại trong `UPDATE` vì giữa lúc đọc id và lúc update, dòng có thể đã đổi.
- Lô theo khoảng id liên tục (`BETWEEN`) cho mỗi transaction một vùng khoá gọn.
- Theo dõi độ trễ replica và tự giảm kích thước lô khi trễ tăng.

Đoạn code này viết theo `JdbcTemplate`/`TransactionTemplate` của Spring và chưa chạy; vòng lặp chia lô cùng ý tưởng đã chạy trong bài xoá dữ liệu cũ.
::::

## Ghi nhớ

- [ ] Kể được bốn kiểu transaction gây hại và cách sửa từng kiểu.
- [ ] Chia lô theo khoá chính, mỗi lô chạy lại được an toàn.
- [ ] Giải thích vì sao gọi HTTP trong `@Transactional` làm cạn pool, và tách ra thế nào.
- [ ] Biết truy vấn tìm transaction mở lâu, ai chặn ai, transaction bị bỏ rơi trên MySQL lẫn PostgreSQL.
- [ ] Biết vì sao connection leak giữ transaction tới 8 giờ, và công cụ nào bắt được.
- [ ] Kể được timeout ở bốn tầng và vì sao đặt theo user.

## Từ vựng tiếng Anh

| Term | Phát âm | Nghĩa | Ví dụ câu tiếng Anh dùng trong phỏng vấn |
| --- | --- | --- | --- |
| long-running transaction | /ˌlɔːŋˈrʌn.ɪŋ trænˈzæk.ʃən/ | transaction chạy lâu | "Most of our lock waits came from one long-running transaction." |
| stalled transaction | /stɔːld trænˈzæk.ʃən/ | transaction đứng chờ giữa các câu | "The transaction stalled while the app called the payment API." |
| abandoned transaction | /əˈbæn.dənd trænˈzæk.ʃən/ | transaction bị bỏ rơi | "We wrote a report to find abandoned transactions every minute." |
| idle in transaction | /ˈaɪ.dəl ɪn trænˈzæk.ʃən/ | transaction mở mà không chạy gì | "We set an idle-in-transaction timeout to kill abandoned sessions." |
| connection leak | /kəˈnek.ʃən liːk/ | rò connection | "The abandoned transactions came from a connection leak in an error path." |
| lock wait timeout | /lɑːk weɪt ˈtaɪm.aʊt/ | thời gian chờ khoá tối đa | "Fifty seconds is far too long a lock wait timeout for a web request." |
| replication lag | /ˌrep.lɪˈkeɪ.ʃən læɡ/ | độ trễ replica | "One huge transaction caused minutes of replication lag." |
| history list length | /ˈhɪs.tər.i lɪst leŋθ/ | số undo chưa dọn | "A growing history list length usually means a transaction was left open." |
