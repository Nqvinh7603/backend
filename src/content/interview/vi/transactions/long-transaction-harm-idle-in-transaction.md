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

Transaction dài **giữ khoá**, **giữ connection** làm cạn pool, và **giữ bản chụp cũ** nên database không dọn được. **"Idle in transaction"** là đã `BEGIN` rồi ngồi chờ.

```mermaid
flowchart TD
  L["Transaction dài<br/>hoặc idle in transaction"] --> K["Giữ khoá dòng<br/>request khác chờ"]
  L --> C["Giữ connection<br/>cạn pool"]
  L --> S["Ghim snapshot MVCC<br/>undo, dead tuple phình"]
```






**3 ý phải nói:**

1. Ba hại: khoá, connection, bản chụp cũ.
2. Transaction chỉ đọc vẫn gây hại.
3. Chỉ bọc câu SQL, gọi API ngoài để bên ngoài.

## 1. Hại cụ thể thế nào?

Giống giữ cửa thang máy để nói điện thoại: chỉ một người chờ mà cả hàng phía sau kẹt theo.

- **Khoá**: UPDATE đầu transaction giữ khoá dòng tới khi commit.
- **Connection**: pool 10 connection, mỗi transaction giữ 1 giây vì gọi HTTP thì chỉ phục vụ **~10 request/giây**.
- **Bản chụp cũ**: MySQL không dọn undo, PostgreSQL VACUUM không dọn được dòng chết, bảng phình to.

## 2. Idle in transaction từ đâu ra?

Khi có `@Transactional`, Spring **tắt autocommit**: mọi câu nằm trong một transaction tới khi commit. Code làm việc khác giữa chừng (gọi API, chờ người dùng) thì session đứng "idle in transaction".

Tìm: `pg_stat_activity` với `state = 'idle in transaction'` (PostgreSQL), `information_schema.innodb_trx` (MySQL).

## 3. Phòng ngừa?

- Transaction **chỉ bao câu SQL**; I/O ngoài làm trước hoặc sau.
- Đặt `idle_in_transaction_session_timeout` (PostgreSQL).
- Cảnh báo khi transaction quá N giây.

## Câu hỏi nối tiếp

- **Bắt connection bị giữ quá lâu?** HikariCP `leakDetectionThreshold`.
- **Gọi API ngoài sau khi lưu?** Gọi sau commit, hoặc ghi outbox.
- **Bẫy:** "Transaction chỉ đọc thì vô hại." Nó vẫn giữ connection và bản chụp cũ.
