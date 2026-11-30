---
title: "Log, metric và trace khác vai trò thế nào? API thỉnh thoảng chậm 5 giây thì bạn dùng cái nào trước?"
level: senior
access: pro
order: 540
subtopic: observability
tags: [observability, tracing, metrics, logging]
posts: [logging-tap-trung-elk-va-structured-log]
related: [traceid-mdc-request-logging, centralized-logging-elk-architecture, blue-green-vs-canary-deployment]
---

## Trả lời ngắn

**Metric** trả lời "**có vấn đề không, lớn cỡ nào, từ khi nào**", chi phí thấp, dùng để alert. **Trace** trả lời "**chậm ở đâu**" trong chuỗi gọi. **Log** trả lời "**chính xác chuyện gì**" với một request. Sự cố chậm thỉnh thoảng: metric (histogram p99, tương quan thời gian) → trace của request chậm để thấy span nào mất 5 giây → traceId để đọc log đúng request đó.

## 1. Điều tra theo các bước nào?

1. **Metric**: p99 tăng lúc nào; trùng deploy, giờ cao điểm, GC pause, pool chờ (`hikaricp_connections_pending`), CPU throttle không? **Một pod hay tất cả?**
2. **Trace**: lọc trace > 3 giây (tail-based sampling giữ đủ trace chậm). Span chậm là DB, cổng thanh toán, hay **khoảng trống không có span** (chờ thread pool, GC, lock)?
3. **Log**: theo traceId xem retry, timeout, câu SQL, tham số.

## 2. Con số 5 giây gợi ý gì?

Thường là **một timeout mặc định**, không phải xử lý chậm thật:

- Connect timeout, DNS.
- Retry sau timeout.
- `connectionTimeout` của pool.

## 3. Ba loại tín hiệu khác nhau thế nào?

| | Metric | Trace | Log |
|---|---|---|---|
| Câu hỏi | Bao nhiêu, xu hướng | Ở đâu trong chuỗi gọi | Chi tiết gì |
| Chi phí | Thấp (tổng hợp) | Vừa (cần sampling) | Cao (theo dòng) |
| Alert | Chính | Hiếm | Hạn chế |

## 4. Nối ba thứ với nhau thế nào?

- **traceId** trong log và trace; **exemplar** (điểm metric gắn traceId mẫu).
- **OpenTelemetry** làm chuẩn thu thập chung.
- Spring Boot 3 và 4: Micrometer cho metric và tracing, xuất qua OTLP; **Spring Boot 4** gom vào `spring-boot-starter-opentelemetry`.

## Tóm tắt

- Metric: có vấn đề không; trace: ở đâu; log: chi tiết gì.
- Thứ tự: metric → trace → log theo traceId.
- Số tròn như 5 giây thường là một timeout.
- Nối bằng traceId, exemplar, OpenTelemetry.

## Câu hỏi nối tiếp

- **Alert theo gì?** SLO (tỉ lệ request dưới 300 ms) và burn rate, không theo ngưỡng CPU.
- **Sampling 1% có mất trace chậm hiếm không?** Có với head-based; tail-based giữ trace lỗi/chậm.
- **Bẫy:** "Có log tập trung là đủ observability." Thiếu metric và trace thì khó biết bắt đầu tìm từ đâu.

::::deep[Đọc percentile cho đúng]
Trung bình che outlier: luôn nhìn percentile tính từ **histogram**. Không lấy trung bình các p99 của từng pod; gộp histogram rồi tính (`histogram_quantile(0.99, sum by (le) (rate(http_server_requests_seconds_bucket[5m])))`). Kiểm tra thêm p99 theo từng pod: chỉ một pod chậm thường là node có vấn đề, noisy neighbor, hoặc pod đó đang GC nặng.
::::
