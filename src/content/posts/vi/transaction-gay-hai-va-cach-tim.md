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
```mermaid
flowchart LR
  A["Transaction gây hại"] --> B["Quá lớn: chia lô"]
  A --> C["Chạy lâu: index, timeout"]
  A --> D["Treo giữa chừng: HTTP ra ngoài"]
  A --> E["Bị bỏ rơi: sửa leak"]
```

- Bốn kiểu: **quá lớn**, **chạy lâu**, **treo giữa chừng**, **bị bỏ rơi** (client mất, transaction còn mở).
- Quá lớn: **chia lô** theo khoá chính, mỗi lô ngắn và chạy lại được an toàn.
- Không gọi HTTP trong `@Transactional`: lock và connection bị giữ suốt lúc gọi.
- Tìm: MySQL `innodb_trx` + processlist `Sleep`; PostgreSQL `state = 'idle in transaction'`.
- **Connection leak** giữ transaction tới 8 giờ (`wait_timeout` của MySQL), pool không thấy.

**Đọc tiếp nếu:** pool connection cạn mà DB gần như rảnh, hoặc bạn sắp chạy một `UPDATE` cho cả bảng.
:::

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

## 1. Vấn đề

`checkout()` có `@Transactional`: khoá dòng order bằng `FOR UPDATE`, gọi cổng thanh toán, rồi ghi kết quả. Cổng treo 30 giây. Mỗi request giữ một connection 30 giây, pool 20 connection **cạn sau 20 request**, cả service đứng; DB chỉ thấy vài transaction "idle".

## 2. Ý chính

Transaction như cầm chìa khoá phòng họp: họp lâu, ra ngoài gọi điện hay quên trả chìa đều bắt người khác đứng chờ. Mỗi kiểu có nguyên nhân và cách chữa riêng.

| Kiểu | Đặc điểm | Nguyên nhân hay gặp | Chữa |
| --- | --- | --- | --- |
| **Quá lớn** | sửa hàng triệu dòng | một `UPDATE`/`DELETE` cho cả bảng | chia lô theo khoá chính |
| **Chạy lâu** | `BEGIN` tới `COMMIT` quá lâu | thiếu index, N+1, chờ lock | sửa gốc, rồi đặt timeout |
| **Treo giữa chừng** | đứng yên giữa các câu | gọi HTTP, render PDF trong transaction | gọi ngoài trước hoặc sau transaction |
| **Bị bỏ rơi** | client mất, transaction còn | connection leak | try-with-resources, leak detection |

### 2.1 Timeout ở tầng nào?

| Tầng | Bắt được | Giới hạn |
| --- | --- | --- |
| Ứng dụng: `@Transactional(timeout = 5)` | transaction quá hạn | không bắt được leak |
| Pool: `leakDetectionThreshold` (HikariCP) | connection mượn quá lâu, in stack trace | chỉ log |
| DB: `lock_timeout`, `statement_timeout`, `idle_in_transaction_session_timeout` | chờ lock, câu chậm, đứng yên | đặt thấp giết job batch: đặt theo user |
| Giám sát: tuổi transaction già nhất | mọi kiểu | chỉ báo, không chặn |

`innodb_lock_wait_timeout` mặc định 50 giây, quá dài cho web. MySQL không có tham số cắt transaction đứng yên; `wait_timeout` (8 giờ) chỉ đóng connection rảnh.

### 2.2 Chi tiết hay nhầm

- Chia lô mất tính nguyên tử của cả thao tác: mỗi lô phải **chạy lại được** (`WHERE status <> 'ARCHIVED'`).
- Autocommit bật mặc định ở JDBC; DDL như `ALTER TABLE` gây **commit ngầm** ở MySQL.
- `SET TRANSACTION ISOLATION LEVEL` không có `SESSION` chỉ áp cho transaction kế tiếp; đổi ở mức session trong pool sẽ "rò" sang request sau.

## 3. Trong Java

```java
public void checkout(long orderId, String idemKey) {
    tx.executeWithoutResult(s -> orders.markPaying(orderId));          // transaction ngắn 1
    PaymentResult r = paymentClient.charge(orderId, idemKey);          // HTTP ngoài transaction
    tx.executeWithoutResult(s -> orders.applyResult(orderId, r));      // transaction ngắn 2
}

// Chia lô: mỗi lô một transaction ngắn, đi theo khoá chính
long lastId = 0;
while (true) {
    List<Long> ids = jdbc.queryForList("""
        SELECT id FROM orders WHERE id > ? AND created_at < '2024-01-01' AND status <> 'ARCHIVED'
        ORDER BY id LIMIT 5000""", Long.class, lastId);
    if (ids.isEmpty()) break;
    tx.executeWithoutResult(s -> jdbc.update(
        "UPDATE orders SET status = 'ARCHIVED' WHERE id BETWEEN ? AND ? AND status <> 'ARCHIVED'",
        ids.getFirst(), ids.getLast()));
    lastId = ids.getLast();                                            // nghỉ ngắn nếu replica trễ
}
```

Ngôn ngữ khác: Go `database/sql` cần `defer tx.Rollback()` ngay sau `BeginTx` để không bỏ rơi transaction khi lỗi.

::::deep[Truy vấn tìm transaction bị bỏ rơi]
```sql
-- MySQL: transaction mở mà connection đang Sleep
SELECT t.trx_mysql_thread_id AS conn_id, p.user, p.host, p.time AS idle_s,
       TIMESTAMPDIFF(SECOND, t.trx_started, NOW()) AS trx_age_s, t.trx_rows_locked
FROM information_schema.innodb_trx t
JOIN information_schema.processlist p ON p.id = t.trx_mysql_thread_id
WHERE p.command = 'Sleep' ORDER BY trx_age_s DESC;

-- PostgreSQL
SELECT pid, application_name, now() - xact_start AS trx_age, now() - state_change AS idle_for
FROM pg_stat_activity WHERE state = 'idle in transaction' ORDER BY xact_start;
```

Đặt `ApplicationName` (PostgreSQL) hoặc `connectionAttributes` (MySQL) khác nhau cho từng service thì báo cáo chỉ thẳng service nào leak. `KILL` là việc cuối cùng: InnoDB phải rollback toàn bộ.
::::

## 4. Làm việc với AI

**Giao cho AI:** tách method `@Transactional` có HTTP thành hai transaction ngắn, job chia lô, truy vấn báo cáo transaction mở lâu.

**Tự kiểm trong code AI viết:**

- [ ] Không có HTTP client, gửi email hay render file bên trong `@Transactional`.
- [ ] `UPDATE`/`DELETE` hàng loạt có chia lô và chạy lại được.
- [ ] Connection mượn tay đều nằm trong try-with-resources.
- [ ] HikariCP có `leakDetectionThreshold` ở môi trường test.
- [ ] Timeout DB đặt theo user: thấp cho web app, cao hơn cho job.

## 5. Bài tập

### Bài 1: HLL tăng đều cả ngày

MySQL: history list length tăng đều từ sáng tới chiều, query chậm dần. `innodb_trx` có một transaction tuổi 6 giờ, `trx_rows_locked = 1`, processlist báo `Sleep` 6 giờ từ host của service `report`. Chẩn đoán, việc làm trong 15 phút, sửa gốc.

::::deep[Lời giải Bài 1]
- **Chẩn đoán**: transaction bị bỏ rơi do connection leak trong service `report`. Read view của nó chặn purge ở mọi bảng, nên HLL tăng và đọc chậm dần.
- **15 phút**: `KILL <conn_id>` (rollback chỉ 1 dòng nên nhanh); theo dõi HLL giảm về mức nền.
- **Sửa gốc**: bật `leakDetectionThreshold = 30000` để lấy stack trace nơi mượn mà không trả, sửa code bằng try-with-resources hoặc để Spring quản lý transaction. Thêm cảnh báo tuổi transaction già nhất quá 5 phút; hạ `wait_timeout` cho user của app chỉ là lưới an toàn.
::::

### Bài 2: Archive 20 triệu dòng

AI đề xuất `UPDATE orders SET status = 'ARCHIVED' WHERE created_at < '2024-01-01'` chạy ban đêm "cho nhanh". Bảng 20 triệu dòng, có replica phục vụ đọc. Vì sao không ổn, làm thế nào?

::::deep[Lời giải Bài 2]
Một transaction khoá rất nhiều dòng (kèm gap lock ở RR), sinh nhiều undo và redo, replica áp cả transaction một lần nên trễ hàng chục phút; hỏng giữa chừng thì rollback cũng lâu như lúc chạy.

Làm theo vòng chia lô ở mục 3: lô 5.000 dòng theo khoá chính, điều kiện lặp lại trong `UPDATE`, theo dõi độ trễ replica và giảm kích thước lô khi trễ tăng.
::::

## Tóm tắt

- Bốn kiểu: quá lớn, chạy lâu, treo giữa chừng, bị bỏ rơi.
- Chia lô theo khoá chính, mỗi lô chạy lại được.
- HTTP ra ngoài transaction: hai transaction ngắn và idempotency key.
- Connection leak giữ transaction hàng giờ; bắt bằng leak detection.
- Timeout ở bốn tầng, đặt theo user.

Đọc thêm: [Lock trong InnoDB](/posts/innodb-lock-va-data-locks).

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
