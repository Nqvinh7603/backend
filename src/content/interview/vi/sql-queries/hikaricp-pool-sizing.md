---
title: "Bạn chọn kích thước connection pool thế nào, và khi nào cần PgBouncer?"
level: senior
access: pro
order: 1220
tags: [connection-pool, hikaricp, pgbouncer, capacity]
posts: [connection-pool-hikaricp]
related: [connection-pool-why-hikaricp, hikaricp-connection-timeout-pool-exhaustion]
---

## Trả lời ngắn

Bắt đầu từ Little's Law: số connection cần ≈ throughput × thời gian giữ connection; đối chiếu với năng lực DB (gợi ý kinh điển `core × 2 + số đĩa`), rồi chia cho số instance và đảm bảo tổng nhỏ hơn `max_connections`. Sau đó tải thử, theo dõi `pending`, `usage` và CPU/IO của DB. Chỉ tăng khi có người chờ và DB còn dư; DB đã bão hoà thì giảm thời gian giữ. Quá nhiều instance thì đặt PgBouncer ở giữa.

## Giải thích sâu

### Tính thử

500 req/s, mỗi request giữ connection trung bình 8 ms → cần ~4 connection đồng thời; thêm biên cho p99 → 8–10. Với 20 pod × 10 = 200 connection: PostgreSQL mỗi connection là một process (vài MB RAM), quá nhiều connection làm tăng context switch và tranh khoá, throughput giảm chứ không tăng. Pool nhỏ, cố định (`minimumIdle = maximumPoolSize`) thường tốt nhất.

### Virtual threads

Không cần tăng pool: DB vẫn chỉ xử lý song song được bấy nhiêu. Nhưng trước đây 200 thread Tomcat tự giới hạn số người chờ; với virtual thread có thể hàng nghìn request cùng chờ connection, nên `connectionTimeout` phải ngắn và nên có giới hạn đồng thời rõ (semaphore, bulkhead). Trên JDK 21–23 để ý pinning khi driver dùng `synchronized` quanh I/O (JDK 24 đã gỡ phần lớn).

### PgBouncer transaction mode

Ghép hàng nghìn connection client vào vài chục connection server, nhưng connection server được trả về sau mỗi transaction, nên hỏng mọi thứ gắn với session: `SET` cấp session, advisory lock session, `LISTEN/NOTIFY`, bảng tạm, cursor `WITH HOLD`, prepared statement phía server. Cách xử lý: `SET LOCAL` trong transaction, PgBouncer 1.21+ với `max_prepared_statements`, hoặc `prepareThreshold=0` ở pgjdbc.

## Mẹo trả lời / Câu hỏi nối tiếp

- Metric cần xem: `hikaricp.connections.pending`, `.usage` (thời gian giữ), `.acquire` (thời gian chờ mượn).
- Autoscaling pod phải tính tổng connection ở số pod tối đa, không phải số pod trung bình.
- Ý Senior: tách pool cho luồng khác nhau (API vs batch) để batch không bóp nghẹt API.
- **Hiểu lầm thường gặp:** pool = số thread của Tomcat (200) — gần như luôn quá lớn.
