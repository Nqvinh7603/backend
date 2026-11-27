---
title: "Log, metric và trace khác vai trò thế nào? API thỉnh thoảng chậm 5 giây thì bạn dùng cái nào trước?"
level: senior
access: pro
order: 240
tags: [observability, tracing, metrics, logging]
posts: [logging-tap-trung-elk-va-structured-log]
related: [traceid-mdc-request-logging, centralized-logging-elk-architecture, blue-green-vs-canary-deployment]
---

## Trả lời ngắn

Metric trả lời "có vấn đề không, lớn cỡ nào, từ khi nào" với chi phí thấp và dùng để alert. Trace trả lời "chậm ở đâu" trong chuỗi gọi giữa các service. Log trả lời "chính xác chuyện gì đã xảy ra" với một request cụ thể. Với sự cố chậm thỉnh thoảng: bắt đầu từ metric (histogram latency p99, tương quan thời gian), nhảy sang trace của các request chậm để thấy span nào mất 5 giây, rồi dùng traceId để đọc log đúng request đó.

## Giải thích sâu

### Quy trình cụ thể

1. **Metric:** p99 của endpoint tăng lúc nào, có trùng deploy, giờ cao điểm, GC pause, connection pool chờ (`hikaricp_connections_pending`), CPU throttle không? Chỉ một pod hay tất cả?
2. **Trace:** lọc trace có duration > 3 giây (tail-based sampling giữ lại đủ trace chậm). Span chậm là gọi DB, gọi cổng thanh toán bên ngoài, hay khoảng trống không có span (chờ thread pool, GC, lock)?
3. **Log:** theo traceId xem retry, timeout, câu SQL, tham số.

Con số 5 giây là gợi ý mạnh: thường là một timeout mặc định (connect timeout, DNS, retry sau timeout, `connectionTimeout` của pool) chứ không phải xử lý chậm thật.

### Vai trò và chi phí

| | Metric | Trace | Log |
|---|---|---|---|
| Câu hỏi | Bao nhiêu, xu hướng | Ở đâu trong chuỗi gọi | Chi tiết gì |
| Chi phí | Thấp (tổng hợp) | Vừa (cần sampling) | Cao (theo dòng) |
| Alert | Chính | Hiếm | Hạn chế |

Kết nối ba thứ bằng traceId và exemplar (điểm metric gắn traceId mẫu), dùng OpenTelemetry làm chuẩn thu thập chung. Spring Boot 3 và 4: Micrometer cho metric và tracing, xuất qua OTLP; Spring Boot 4 gom vào `spring-boot-starter-opentelemetry`.

## Mẹo trả lời / Câu hỏi nối tiếp

- Ý ghi điểm: alert theo SLO (tỉ lệ request dưới 300 ms) và burn rate thay vì ngưỡng CPU.
- Trung bình che giấu outlier; luôn nhìn percentile từ histogram, không lấy trung bình của các p99.
- Hỏi tiếp: "Sampling 1% thì trace chậm hiếm có bị mất không?" — có với head-based; tail-based sampling giữ trace lỗi/chậm.
- **Hiểu lầm thường gặp:** có log tập trung là đủ observability; thiếu metric và trace thì khó biết bắt đầu tìm từ đâu.
