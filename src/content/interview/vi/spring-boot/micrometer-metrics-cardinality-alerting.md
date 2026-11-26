---
title: "Counter, Gauge, Timer trong Micrometer khác nhau thế nào? Đặt metric và cảnh báo cho một API thanh toán ra sao?"
level: mid
access: pro
order: 220
tags: [micrometer, metrics, alerting, observability]
posts: [spring-boot-actuator-va-giam-sat-production, xoa-du-lieu-cu-an-toan]
related: [spring-boot-actuator-endpoints-security, kubernetes-liveness-readiness-spring-boot, distributed-scheduled-jobs-quartz-shedlock]
---

## Trả lời ngắn

Counter chỉ tăng (số request, số lỗi), Gauge là giá trị tức thời lên xuống (độ dài queue, số kết nối đang dùng), Timer đo cả số lần lẫn thời gian và cho percentile/histogram (latency). Dùng sai phổ biến: dùng Gauge để đếm request, hoặc Counter cho giá trị có thể giảm. Tag phải có cardinality thấp: gắn `userId` hay `orderId` tạo ra hàng triệu time series, làm Prometheus phình bộ nhớ và chậm. Cảnh báo nên dựa trên triệu chứng người dùng thấy: tỉ lệ lỗi và latency so với SLO.

## Giải thích sâu

```java
Timer.builder("payment.request")
     .tag("provider", "vnpay")             // vài giá trị: OK
     .tag("outcome", "success")            // success/declined/error: OK
     .publishPercentileHistogram()
     .register(registry)
     .record(() -> gateway.charge(req));
```

Mỗi tổ hợp giá trị tag là một time series riêng. `provider` × `outcome` × `uri` vài trăm series là ổn; thêm `userId` là bùng nổ. Thông tin theo từng user thuộc về log và trace (có `traceId`), không thuộc về metric. Chú ý tag `uri` phải là template (`/orders/{id}`), Spring đã làm sẵn; đừng tự gắn URL thật.

Cảnh báo cho API thanh toán:

| Tín hiệu | Ví dụ ngưỡng |
|---|---|
| Tỉ lệ lỗi 5xx/timeout | > 2% trong 5 phút |
| Latency p99 | > 3s trong 10 phút |
| Tỉ lệ thanh toán thành công | Giảm 30% so với cùng giờ tuần trước |
| Đơn ở trạng thái `PENDING` quá lâu | > 50 đơn quá 15 phút |
| Burn rate SLO | Tiêu ngân sách lỗi nhanh gấp 14 lần |

Job chạy âm thầm ngừng (cron chết, lock kẹt) không sinh lỗi nào, nên phải cảnh báo theo **sự vắng mặt**: job ghi gauge `last_success_timestamp`, cảnh báo khi `time() - last_success > 2 × chu kỳ`, hoặc dùng dead man's switch (job ping một URL heartbeat, không ping thì báo).

## Mẹo trả lời / Câu hỏi nối tiếp

- Nối tiếp: percentile tính ở client không gộp được giữa các pod; dùng histogram và `histogram_quantile` ở Prometheus.
- Ý ghi điểm: mọi alert phải actionable và có runbook; alert theo nguyên nhân (CPU 80%) thường gây nhiễu.
- Dùng `MeterFilter` để chặn tag cardinality cao từ thư viện.
- **Hiểu lầm thường gặp:** "trung bình latency là đủ". Trung bình che mất nhóm request chậm; người dùng đau ở p99.
