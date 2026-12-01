---
title: "Counter, Gauge, Timer trong Micrometer khác nhau thế nào? Đặt metric và cảnh báo cho một API thanh toán ra sao?"
level: mid
access: pro
order: 540
subtopic: jobs-ops
tags: [micrometer, metrics, alerting, observability]
posts: [spring-boot-actuator-va-giam-sat-production, xoa-du-lieu-cu-an-toan]
related: [spring-boot-actuator-endpoints-security, kubernetes-readiness-liveness-probes, distributed-scheduled-jobs-quartz-shedlock]
quiz:
  question: "Bạn thêm tag `userId` vào Timer `payment.latency` cho dễ điều tra. Hệ quả chính là gì?"
  options:
    - "Không sao: Prometheus gộp các giá trị tag thành một series"
    - "Timer mất percentile vì tag không phải số"
    - "Mỗi user sinh một time series, số series bùng nổ làm nặng hệ metric"
    - "Micrometer từ chối tag có hơn 100 giá trị ngay lúc khởi động"
  answer: 2
  why: "Mỗi tổ hợp giá trị tag là một time series riêng, nên `userId` tạo hàng triệu series. Dữ liệu theo user để vào log/trace; tag chỉ dùng giá trị ít như status, endpoint."
---

## Trả lời ngắn

**Counter** chỉ tăng, **Gauge** là giá trị tức thời lên xuống, **Timer** đo số lần lẫn thời gian và cho percentile. Tag phải **cardinality thấp**, và cảnh báo theo **triệu chứng người dùng thấy** so với SLO.

```mermaid
flowchart TD
  Q["Cần đo gì?"] -->|"đếm sự kiện"| C["Counter"]
  Q -->|"giá trị lên xuống"| G["Gauge"]
  Q -->|"thời gian, percentile"| T["Timer"]
  C --> A["Alert: tỉ lệ lỗi"]
  T --> L["Alert: latency so SLO"]
```

**3 ý phải nói:**

1. **Counter** (số request, số lỗi), **Gauge** (độ dài queue), **Timer** (latency, có percentile).
2. Tag **cardinality thấp**: gắn `userId` là tạo hàng triệu time series; dữ liệu theo user để vào log/trace.
3. Cảnh báo theo **triệu chứng và SLO**, không theo CPU; job ngầm thì báo khi **vắng tín hiệu thành công**.

## 1. Ba loại metric khác nhau thế nào?

| Loại | Giá trị | Ví dụ |
|---|---|---|
| Counter | Chỉ tăng | Số request, số lỗi |
| Gauge | Lên xuống, đọc tức thời | Độ dài queue, kết nối đang dùng |
| Timer | Số lần + tổng thời gian + histogram | Latency gọi cổng thanh toán |

Dùng sai hay gặp: Gauge để đếm request, hoặc Counter cho giá trị có thể giảm.

## 2. Vì sao tag `userId` nguy hiểm?

Mỗi tổ hợp giá trị tag là **một time series riêng**. `provider` × `outcome` × `uri` vài trăm series là ổn; thêm `userId` là bùng nổ, Prometheus phình bộ nhớ và chậm.

```java
Timer.builder("payment.request")
     .tag("provider", "vnpay")     // vài giá trị: OK
     .tag("outcome", "success")    // success/declined/error: OK
     .publishPercentileHistogram()
     .register(registry)
     .record(() -> gateway.charge(req));
```

Thông tin theo từng user thuộc về **log và trace** (có `traceId`), không thuộc về metric.

## 3. Cảnh báo cho API thanh toán đặt thế nào?

| Tín hiệu | Ví dụ ngưỡng |
|---|---|
| Tỉ lệ lỗi 5xx/timeout | > 2% trong 5 phút |
| Latency p99 | > 3s trong 10 phút |
| Tỉ lệ thanh toán thành công | Giảm 30% so với cùng giờ tuần trước |
| Đơn `PENDING` quá lâu | > 50 đơn quá 15 phút |
| Burn rate SLO | Tiêu ngân sách lỗi nhanh gấp ~14 lần |

## 4. Job chết âm thầm thì phát hiện sao?

Nó không sinh lỗi nào, nên cảnh báo theo **sự vắng mặt**:

- Job ghi gauge `last_success_timestamp`; báo khi `time() - last_success > 2 × chu kỳ`.
- Hoặc **dead man's switch**: job ping URL heartbeat, không ping là báo.

## Câu hỏi nối tiếp

- **Percentile tính ở client có gộp giữa các pod được không?** Không. Dùng histogram và `histogram_quantile` ở Prometheus.
- **Thư viện tự thêm tag cardinality cao?** Chặn bằng `MeterFilter`.
- **Alert thế nào là tốt?** Actionable (đọc xong biết làm gì) và có runbook; alert theo nguyên nhân như CPU 80% thường gây nhiễu.
- **Bẫy:** "Latency trung bình là đủ." Trung bình che nhóm request chậm; người dùng đau ở p99.

::::deep[Tag `uri` và URL thật]
Tag `uri` phải là template (`/orders/{id}`), không phải URL thật (`/orders/123`). Spring MVC và WebFlux đã gắn template sẵn trong `http.server.requests`. Lỗi hay gặp là tự tạo metric và gắn `request.getRequestURI()`, hoặc client HTTP gọi URL đã nối sẵn id: mỗi id thành một series mới.
::::
