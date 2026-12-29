---
title: "Transaction gây hại: quá lớn, chạy lâu, treo giữa chừng, bị bỏ rơi"
description: "Cổng thanh toán treo 30 giây, 20 request là đủ làm cạn pool, trong khi database gần như không làm gì. Cách tìm và sửa bốn kiểu transaction mở quá lâu, từ gọi HTTP bên trong, connection bị rò, tới một UPDATE cho cả bảng."
date: 2026-11-18
area: database
level: senior
access: pro
kind: concept
series: backend-advanced
tags: [long-running-transaction, idle-in-transaction, connection-leak, batch-update, lock-wait]
---

> Cụm bài **Transaction và locking chuyên sâu**: [1. Transaction từ bên trong](/posts/transaction-ben-trong-mvcc-undo-log) · **2. Transaction gây hại** · [3. Lock trong InnoDB](/posts/innodb-lock-va-data-locks) · [4. Optimistic, pessimistic và bài đặt vé](/posts/optimistic-va-pessimistic-locking)

:::summary
Transaction còn mở là còn giữ khoá và một connection, kể cả khi nó không chạy câu nào. Đưa lời gọi HTTP ra ngoài, chia các câu UPDATE lớn thành lô, và tìm những connection mượn rồi không trả. Timeout đặt ở nhiều tầng, vì mỗi tầng chỉ thấy một kiểu lỗi.
:::

::::sheet
### Bốn kiểu transaction gây hại
Transaction mở lâu giữ lock và **snapshot**. Bên khác muốn ghi phải chờ, InnoDB không dọn được undo log, PostgreSQL không VACUUM được dead tuple.

| Kiểu | Đặc điểm |
| --- | --- |
| Quá lớn | Sửa quá nhiều dòng |
| Chạy lâu | Từ BEGIN tới COMMIT quá lâu |
| Treo giữa chừng | Không chạy gì giữa hai câu SQL |
| Bị bỏ rơi | Code đã thoát, transaction còn mở |

### Chia UPDATE lớn thành lô theo khoá chính
Một câu `UPDATE` cả bảng khoá rất nhiều dòng, làm replica trễ và rollback lâu. Hãy chia lô theo khoá chính, mỗi lô phải chạy lại được an toàn.

```sql
-- MySQL (PostgreSQL không có UPDATE ... LIMIT: dùng id IN (SELECT ... LIMIT))
-- lặp tới khi affected rows = 0
UPDATE orders SET status = 'ARCHIVED'
WHERE created_at < '2024-01-01'
  AND status <> 'ARCHIVED'
ORDER BY id
LIMIT 5000;
```

### Transaction chạy lâu và treo giữa chừng
Transaction chạy lâu thường do thiếu index, N+1 hoặc chờ lock. Transaction treo giữa chừng thường do ứng dụng gọi HTTP giữa hai câu SQL.

```mermaid
flowchart TD
  A["Tx 1: ghi PAYING, commit"] --> B["Gọi cổng thanh toán, ngoài tx"]
  B --> C["Tx 2: ghi kết quả"]
  C --> D["Idempotency key để retry an toàn"]
```

### Transaction bị bỏ rơi do connection leak
**Connection leak** là khi code mượn connection, gặp exception rồi không trả về pool. Transaction vẫn mở, MySQL chỉ cắt sau **wait_timeout**, mặc định 8 giờ.

- Tìm trên MySQL: nối `innodb_trx` với processlist, lọc `command = 'Sleep'`
- Tìm trên PostgreSQL: lọc `state = 'idle in transaction'`
- Tìm code gây leak: bật `leakDetectionThreshold` của HikariCP
- Sửa: try-with-resources hoặc để Spring quản lý

### Đặt timeout ở bốn tầng
Mỗi tầng chỉ phát hiện một kiểu lỗi. Timeout database đặt theo user, job batch cao hơn web app.

| Tầng | Công cụ |
| --- | --- |
| Ứng dụng | `@Transactional(timeout = 5)`, timeout của HTTP client |
| Pool | `leakDetectionThreshold` (chỉ ghi log) |
| Database | `lock_timeout`, `idle_in_transaction_session_timeout` |
| Giám sát | Tuổi transaction già nhất, history list length |

### Ghi nhớ
- Ở REPEATABLE READ (mặc định của MySQL), transaction chỉ có `SELECT` vẫn giữ snapshot và cản dọn bản cũ.
- `innodb_lock_wait_timeout` mặc định 50 giây, quá dài cho web.
- Kill transaction lớn thì InnoDB giữ lock tới khi rollback xong.
- Trên MySQL, `SET TRANSACTION` thiếu `SESSION` chỉ áp dụng cho transaction kế tiếp.
### Điểm phỏng vấn
- "Idle in transaction" nguy hiểm vì sao? → Nó không chạy gì nhưng vẫn giữ lock và snapshot.
- Sửa `UPDATE` triệu dòng thế nào? → Chia lô theo khoá chính, mỗi lô chạy lại được an toàn.
- Đặt timeout ở đâu? → Ở ứng dụng, pool, database, kèm cảnh báo giám sát.
### Lỗi thường gặp
- Gọi HTTP trong `@Transactional`, cổng thanh toán treo 30 giây là pool cạn.
- Đặt timeout database thấp cho mọi user, làm job batch hợp lệ bị huỷ.
- Tưởng hai câu `UPDATE` nằm chung transaction khi autocommit đang bật.
::::

Hàm `checkout()` có `@Transactional`. Nó khoá đơn hàng bằng `FOR UPDATE`, gọi cổng thanh toán, rồi ghi kết quả. Bình thường cổng trả lời trong nửa giây. Tối nay nó treo 30 giây.

Pool có 20 connection. Request thứ 20 lấy connection cuối cùng. Từ request 21, mọi API đều đứng, kể cả trang danh sách sản phẩm chẳng liên quan gì tới thanh toán. Bạn mở database ra xem thì CPU gần như bằng không, chỉ có 20 transaction đang mở. Chúng không chạy câu nào, chúng đang đợi code của bạn.

## Đưa lời gọi HTTP ra ngoài transaction

Tách thành hai transaction ngắn, lời gọi HTTP nằm ở giữa:

```java
public void checkout(long orderId, String idemKey) {
    tx.executeWithoutResult(s -> orders.markPaying(orderId));          // transaction ngắn 1
    PaymentResult r = paymentClient.charge(orderId, idemKey);          // HTTP ngoài transaction
    tx.executeWithoutResult(s -> orders.applyResult(orderId, r));      // transaction ngắn 2
}
```

Cổng có treo thì chỉ thread của request đó phải chờ, connection đã trả lại pool.

Cách này còn một trường hợp bạn phải tự xử lý. App chết ngay sau khi trừ tiền thì đơn mắc lại ở trạng thái đang thanh toán. Vì vậy cần một job quét các đơn như thế, hỏi lại cổng rồi ghi nốt kết quả. `idemKey` là để gọi lại mà khách không bị trừ tiền hai lần. Gửi email, dựng PDF, đẩy file lên S3 cũng nên ở ngoài transaction như vậy.

## Tìm và sửa connection leak

Kiểu này khó phát hiện hơn. Một đoạn code tự mượn connection, mở transaction, gặp exception rồi thoát ra mà không đóng, gọi là connection leak (rò connection). Connection đó không về pool nữa, còn transaction của nó vẫn mở. MySQL đợi tới `wait_timeout`, mặc định 8 giờ, mới cắt.

Muốn tìm nó thì lọc những connection đang ngủ mà transaction vẫn mở:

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

Nên đặt tên riêng cho từng service để biết ai đang giữ. PostgreSQL dùng `ApplicationName`, tên hiện ở cột `application_name`. MySQL dùng `connectionAttributes`, tên nằm trong bảng `performance_schema.session_connect_attrs`. Để tìm đúng dòng code, bật `leakDetectionThreshold` của HikariCP, nó in stack trace nơi đã mượn. Sửa thì dùng try-with-resources, hoặc để Spring lo hết. Xem thêm [cách bắt connection leak](https://steelreed.com/interview/sql-queries/hikaricp-connection-leak-detection/).

Đừng vội `KILL`. Transaction đã sửa nhiều dòng thì MySQL phải rollback hết chỗ đó, trong lúc ấy khoá vẫn còn.

## Chia UPDATE lớn thành nhiều lô

Hai kiểu trên giữ transaction mở mà không làm gì. Kiểu này làm quá nhiều việc trong một transaction, ví dụ một câu `UPDATE` đổi trạng thái cho hàng triệu đơn cũ. Nó khoá từng ấy dòng tới khi xong, replica cũng trễ theo. Chia nhỏ ra:

```java
// Chia lô: mỗi lô một transaction ngắn, đi theo khoá chính
long lastId = 0;
while (true) {
    List<Long> ids = jdbc.queryForList("""
        SELECT id FROM orders WHERE id > ? AND created_at < '2024-01-01' AND status <> 'ARCHIVED'
        ORDER BY id LIMIT 5000""", Long.class, lastId);
    if (ids.isEmpty()) break;
    tx.executeWithoutResult(s -> jdbc.update(
        """
        UPDATE orders SET status = 'ARCHIVED'
        WHERE id BETWEEN ? AND ? AND created_at < '2024-01-01' AND status <> 'ARCHIVED'""",
        ids.getFirst(), ids.getLast()));
    lastId = ids.getLast();                                            // nghỉ ngắn nếu replica trễ
}
```

Mỗi lô 5.000 dòng, commit xong mới sang lô sau. Đổi lại, dừng giữa chừng thì nửa bảng đã đổi, nửa chưa. Chấp nhận được nếu chạy lại không gây hại, và điều kiện `status <> 'ARCHIVED'` lo việc đó. Việc nào bắt buộc đổi tất cả cùng một lúc thì đừng chia kiểu này.

Transaction chạy lâu vì thiếu index hay vì N+1 thì sửa câu truy vấn, chia lô không giải quyết được.

## Đặt timeout cho ứng dụng và database

Nhiều người tin rằng `@Transactional(timeout = 5)` sẽ cắt transaction đúng sau 5 giây. Thật ra Spring chỉ kiểm khi bạn chạy câu SQL tiếp theo. Đang kẹt trong lời gọi HTTP thì nó không làm gì được, nên HTTP client phải có timeout của riêng nó.

Phía PostgreSQL, `idle_in_transaction_session_timeout` cắt những transaction mở mà không chạy gì, `lock_timeout` giới hạn thời gian chờ khoá, và từ bản 17 có `transaction_timeout` cho cả transaction. MySQL không có timeout riêng cho transaction mở mà không chạy gì, chỉ có `wait_timeout` cắt mọi connection ngủ quá lâu, nên cần thêm cảnh báo tuổi transaction. Nó có `innodb_lock_wait_timeout`, mặc định 50 giây, quá dài cho một trang web; mình thường hạ xuống vài giây.

Đặt các số này theo user của database: thấp cho user của web app, cao hơn cho user của job. Đặt một số thấp cho cả server thì sớm muộn nó cũng huỷ một job đang chạy đúng.

## Bài tập

### Bài 1: Query chậm dần vì một transaction mở 6 giờ

MySQL, query chậm dần từ sáng tới chiều, history list length tăng đều. Trong `innodb_trx` có một transaction 6 giờ tuổi, `trx_rows_locked = 1`. Processlist cho biết connection đó `Sleep` từ 6 giờ trước, tới từ host của service `report`. Chuyện gì xảy ra, 15 phút đầu bạn làm gì, và sửa gốc ở đâu?

::::deep[Lời giải Bài 1]
Service `report` mượn connection rồi không trả. Transaction còn mở nên MySQL không dọn được bản cũ của mọi bảng, history list length tăng vì vậy.

`KILL <conn_id>` ngay được, vì nó chỉ khoá một dòng, rollback rất nhanh. Rồi nhìn history list length tụt về mức thường ngày.

Bật `leakDetectionThreshold = 30000` cho service đó để lấy stack trace nơi mượn, rồi sửa code. Thêm cảnh báo khi transaction già nhất quá 5 phút. Hạ `wait_timeout` cho user này cũng được, nhưng đó chỉ là biện pháp dự phòng, lỗi trong code vẫn còn.
::::

### Bài 2: UPDATE 20 triệu đơn hàng trong một đêm

AI đề xuất chạy `UPDATE orders SET status = 'ARCHIVED' WHERE created_at < '2024-01-01'` lúc nửa đêm "cho nhanh, đêm không ai dùng". Bảng 20 triệu dòng, có replica phục vụ đọc. Bạn nói gì với người sắp chạy lệnh, và nếu chạy bằng vòng chia lô ở trên thì theo dõi những gì?

::::deep[Lời giải Bài 2]
Câu này là một transaction khổng lồ. Nó khoá mọi dòng nó sửa cho tới khi xong, và ở REPEATABLE READ còn khoá cả khoảng trống. Replica phải áp dụng toàn bộ thay đổi đó trong một lần nên có thể trễ hàng chục phút. Tệ nhất là chạy được hai tiếng thì hỏng: rollback cũng mất cỡ đó, và sáng ra chưa xong.

Chạy theo lô thì nhìn độ trễ của replica sau mỗi lô, trễ tăng thì nghỉ hoặc giảm số dòng. Ghi `lastId` ra log để biết đang ở đâu. Thử trước một lô trên production vào giờ vắng, đo thời gian rồi nhân lên, để biết một đêm có đủ không. Không đủ thì chạy vài đêm, vì dừng giữa chừng không sao cả.
::::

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
