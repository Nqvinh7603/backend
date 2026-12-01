---
title: "Bạn chọn kích thước connection pool thế nào, và khi nào cần PgBouncer?"
level: senior
access: pro
order: 630
subtopic: connection-pool
tags: [connection-pool, hikaricp, pgbouncer, capacity]
posts: [connection-pool-hikaricp]
related: [connection-pool-why-hikaricp, hikaricp-connection-timeout-pool-exhaustion]
quiz:
  question: "Service nhận 200 request/giây, mỗi request giữ connection khoảng 20 ms. Theo Little's Law cần cỡ bao nhiêu connection?"
  options:
    - "Khoảng 200, mỗi request trong giây đó một connection"
    - "Khoảng 4, cộng thêm một ít biên cho p99"
    - "Khoảng 20, bằng thời gian giữ tính theo ms"
    - "Khoảng 400, gấp đôi throughput để chịu đỉnh"
  answer: 1
  why: "Connection cần ≈ throughput × thời gian giữ = 200 × 0,02 giây = 4, cộng biên p99. Lấy số request/giây làm kích thước pool là nhầm: mỗi connection phục vụ nhiều request nối tiếp trong một giây."
---

## Trả lời ngắn

Bắt đầu từ **Little's Law**: số connection cần ≈ **throughput × thời gian giữ connection**, đối chiếu với sức của DB, chia cho số instance và giữ tổng **dưới `max_connections`**. Rồi tải thử: chỉ tăng khi có người chờ **và** DB còn dư.

```mermaid
flowchart TD
  L["Little's Law<br/>throughput × thời gian giữ"] --> D["Đối chiếu sức DB<br/>core × 2 + số đĩa"]
  D --> I["Chia cho số instance"]
  I --> M["Tổng dưới<br/>max_connections"]
  M --> T["Tải thử: tăng khi<br/>có chờ và DB dư"]
```

**3 ý phải nói:**

1. Connection cần ≈ **throughput × thời gian giữ**, cộng biên p99; pool **nhỏ và cố định**.
2. Tổng mọi instance (ở **số pod tối đa**) phải **< `max_connections`**; nhiều instance thì đặt **PgBouncer**, nhớ hạn chế của transaction mode.
3. **Virtual thread** không đòi pool to hơn, nhưng đòi **timeout ngắn**.

## 1. Tính thử một ví dụ?

```text
500 req/s × 8 ms giữ connection   = ~4 connection đồng thời
Thêm biên cho p99                  = 8–10 mỗi instance
20 pod × 10                        = 200 connection tới DB
```

Ở PostgreSQL mỗi connection là **một process** (vài MB RAM). Quá nhiều connection làm tăng context switch và tranh khoá: **throughput giảm**, không tăng.

## 2. Pool nên cố định hay co giãn?

**Nhỏ và cố định** (`minimumIdle = maximumPoolSize`) thường tốt nhất: không tốn thời gian mở connection lúc tải dâng.

## 3. Có virtual thread thì có tăng pool không?

**Không.** DB vẫn chỉ xử lý song song được bấy nhiêu. Nhưng cần để ý:

- Trước đây 200 thread Tomcat **tự giới hạn** số người chờ. Với virtual thread có thể **hàng nghìn** request cùng chờ connection.
- Vì vậy `connectionTimeout` phải ngắn, và nên có giới hạn đồng thời rõ (semaphore, bulkhead).
- JDK 21–23: `synchronized` quanh I/O trong driver làm **ghim** (pin) carrier thread. Từ JDK 24 (JEP 491, có trong Java 25 LTS) phần lớn trường hợp này đã được gỡ.

## 4. PgBouncer transaction mode hỏng những gì?

Ghép hàng nghìn connection client vào vài chục connection server, nhưng connection server **bị trả về sau mỗi transaction**. Mọi thứ gắn với session sẽ hỏng:

- `SET` cấp session, advisory lock cấp session, `LISTEN/NOTIFY`.
- Bảng tạm, cursor `WITH HOLD`.
- Prepared statement phía server.

**Cách xử lý**: `SET LOCAL` trong transaction; PgBouncer 1.21+ với `max_prepared_statements`; hoặc `prepareThreshold=0` ở pgjdbc.

## Câu hỏi nối tiếp

- **Metric nào cần xem?** `hikaricp.connections.pending`, `.usage` (thời gian giữ), `.acquire` (thời gian chờ mượn).
- **API và batch dùng chung pool được không?** Nên tách pool để batch không bóp nghẹt API.
- **Bẫy:** "Pool bằng số thread Tomcat (200)." Gần như luôn quá lớn.
