---
title: "Vì sao transaction dài gây hại? \"Idle in transaction\" và autocommit liên quan thế nào?"
level: mid
access: pro
order: 440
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
  wrong:
    - "SQL nhanh không cứu được: mỗi request vẫn chiếm một connection trọn 1 giây, và chỉ có 10 connection."
    - "Virtual thread giải phóng thread chứ không giải phóng connection. Vẫn 10 connection, mỗi cái bị giữ 1 giây."
    - "Connection không chạy SQL nhưng vẫn bị transaction đang mở giữ, chưa về pool nên request khác không mượn được."
---

## Trả lời ngắn

Transaction dài giữ khoá, giữ connection và ghim snapshot cũ. "Idle in transaction" là session đã mở transaction nhưng đang không chạy câu SQL nào.

```mermaid
flowchart TD
  L["Transaction dài<br/>hoặc idle in transaction"] --> K["Giữ khoá dòng<br/>request khác chờ"]
  L --> C["Giữ connection<br/>cạn pool"]
  L --> S["Ghim snapshot MVCC<br/>undo, dead tuple phình"]
```

**3 ý phải nói:**

1. Ba hại: khoá, connection, snapshot cũ.
2. Transaction chỉ đọc vẫn gây hại.
3. Chỉ bọc câu SQL, gọi API ngoài để bên ngoài.

## 1. Gọi HTTP trong transaction giữ khoá và connection thêm một giây

```java
@Transactional
public void pay(long orderId) {
    orderRepo.markPaying(orderId);   // UPDATE, khoá dòng
    paymentClient.charge(orderId);   // HTTP 1 giây, transaction vẫn mở
}
```

Câu UPDATE chạy vài mili giây, nhưng khoá dòng được giữ tới lúc commit, nên ai cần sửa đơn này phải chờ cả lời gọi HTTP. Connection cũng chưa về pool. Pool 10 connection, mỗi request giữ một cái 1 giây thì service chỉ chạy được khoảng 10 request mỗi giây, dù database đang rảnh.

## 2. Autocommit tắt nên session đứng "idle in transaction"

Khi autocommit bật, mỗi câu SQL tự là một transaction. Vào method `@Transactional`, Spring tắt autocommit và các câu SQL chung một transaction. Trong lúc `charge` chờ HTTP, PostgreSQL ghi session này là `idle in transaction`; tìm nó trong `pg_stat_activity`. MySQL thì xem `information_schema.innodb_trx`.

## 3. Snapshot cũ chặn purge và VACUUM

Database phải giữ những phiên bản dòng mà snapshot đang mở còn có thể đọc. InnoDB không dọn được undo log, còn VACUUM của PostgreSQL phải chừa dòng chết lại, nên bảng to dần.

## 4. Tách lời gọi HTTP ra khỏi transaction

Ghi trạng thái "đang thanh toán" rồi commit, gọi HTTP, sau đó mở transaction thứ hai để ghi kết quả. Đổi lại, bạn phải có job xử lý đơn kẹt khi app chết giữa hai bước. Trên PostgreSQL nên đặt thêm `idle_in_transaction_session_timeout` để ngắt session bị bỏ quên.

## Câu hỏi nối tiếp

- **Tìm code giữ connection quá lâu thế nào?** Bật `leakDetectionThreshold` của HikariCP; log sẽ có stack trace chỗ mượn connection.
- **Gọi API ngoài sau khi lưu?** Gọi sau commit, hoặc ghi outbox nếu không được phép mất.
- **Bẫy:** Transaction chỉ đọc vẫn làm cạn pool nếu chạy lâu, và ở REPEATABLE READ nó còn giữ snapshot cũ tới lúc kết thúc.
