---
title: "Log, metric và trace khác vai trò thế nào? API thỉnh thoảng chậm 5 giây thì bạn dùng cái nào trước?"
level: senior
access: pro
order: 550
subtopic: observability
tags: [observability, tracing, metrics, logging]
posts: [logging-tap-trung-elk-va-structured-log]
related: [traceid-mdc-request-logging, centralized-logging-elk-architecture, blue-green-vs-canary-deployment]
quiz:
  question: "API thỉnh thoảng chậm đúng 5 giây. Bạn điều tra theo thứ tự nào?"
  options:
    - "Log → metric → trace: grep log toàn hệ thống trước"
    - "Trace → log → metric: mở ngẫu nhiên một trace trước"
    - "Chỉ cần log, vì log đã có mọi chi tiết cần thiết"
    - "Metric → trace → log, nối với nhau bằng traceId"
  answer: 3
  why: "Metric cho biết có vấn đề không, lớn cỡ nào, từ khi nào; trace chỉ ra span nào mất 5 giây; log theo traceId cho chi tiết. Grep log trước thì chìm trong dữ liệu mà không biết tìm gì."
---

## Trả lời ngắn

**Metric** trả lời "**có vấn đề không, lớn cỡ nào, từ khi nào**" và dùng để alert; **trace** trả lời "**chậm ở đâu**"; **log** trả lời "**chính xác chuyện gì**". Điều tra đi theo thứ tự đó, nối bằng **traceId**.

```mermaid
flowchart TD
  M["Metric: p99 tăng từ 10:05"] --> T["Trace request chậm:<br/>span nào mất 5 s?"]
  T -->|"traceId"| L["Log của đúng request đó"]
  L --> C["Nguyên nhân: timeout, pool"]
```

**3 ý phải nói:**

1. **Metric** rẻ, dùng để alert; **trace** khoanh vùng trong chuỗi gọi; **log** cho chi tiết.
2. Thứ tự **metric → trace → log theo traceId**; số tròn như **5 giây** thường là một **timeout** (connect, DNS, pool).
3. Nối ba tín hiệu bằng **traceId** trong log, **exemplar** trên metric, và **OpenTelemetry** làm chuẩn thu thập.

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

## Câu hỏi nối tiếp

- **Alert theo gì?** SLO (tỉ lệ request dưới 300 ms) và burn rate, không theo ngưỡng CPU.
- **Sampling 1% có mất trace chậm hiếm không?** Có với head-based; tail-based giữ trace lỗi/chậm.
- **Bẫy:** "Có log tập trung là đủ observability." Thiếu metric và trace thì khó biết bắt đầu tìm từ đâu.

::::deep[Đọc percentile cho đúng]
Trung bình che outlier: luôn nhìn percentile tính từ **histogram**. Không lấy trung bình các p99 của từng pod; gộp histogram rồi tính (`histogram_quantile(0.99, sum by (le) (rate(http_server_requests_seconds_bucket[5m])))`). Kiểm tra thêm p99 theo từng pod: chỉ một pod chậm thường là node có vấn đề, noisy neighbor, hoặc pod đó đang GC nặng.
::::
