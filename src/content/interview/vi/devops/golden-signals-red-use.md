---
title: "Golden signals, RED và USE là gì? Dashboard đầu tiên cho một service nên có gì?"
level: junior
access: pro
order: 810
subtopic: sre
tags: [observability, monitoring, grafana, sre]
posts: [spring-boot-actuator-va-giam-sat-production]
related: [prometheus-grafana-slo-alerting, prometheus-pull-model-cardinality, logs-metrics-traces-incident-debug]
quiz:
  question: "Bạn làm dashboard cho REST API theo RED. Ba biểu đồ là gì?"
  options:
    - "Số request mỗi giây, tỉ lệ lỗi, thời gian phản hồi p95/p99"
    - "CPU, RAM, disk"
    - "Số pod, số node, số namespace"
    - "Số commit, số deploy, số bug"
  answer: 0
  why: "RED là Rate, Errors, Duration, nhìn từ phía người gọi service. CPU, RAM, disk thuộc USE, dùng cho tài nguyên như máy, database, hàng đợi."
  wrong:
    - "Đó là số đo tài nguyên, thuộc USE. Chúng không cho biết người gọi API có được phục vụ tốt không."
    - "Đó là số lượng hạ tầng, không nói gì về request của service."
    - "Đó là số đo quy trình phát triển, không phải sức khoẻ của API lúc đang chạy."
---

## Trả lời ngắn

**RED** cho **service**: Rate, Errors, Duration. **USE** cho **tài nguyên** (CPU, disk, pool): Utilization, Saturation, Errors. **4 golden signals** của Google (latency, traffic, errors, saturation) gộp ý của cả hai.

| Cách đo | Gồm | Ví dụ |
|---|---|---|
| RED | Rate, Errors, Duration | req/s, % 5xx, p99 |
| USE | Utilization, Saturation, Errors | CPU 80%, hàng chờ, lỗi disk |
| Golden signals | latency, traffic, errors, saturation | tổng hợp cho service |

**3 ý phải nói:**

1. RED nhìn từ người dùng.
2. USE tìm chỗ nghẽn tài nguyên.
3. Dùng percentile, không dùng trung bình.

## 1. Dashboard đầu tiên có gì?

Như lái xe: RED là xe chạy êm không, có giật không; USE là đồng hồ nhiệt, xăng, áp suất lốp.

- Hàng trên: RED của API (req/s, % lỗi 5xx, p95, p99).
- Hàng dưới: USE của thứ API phụ thuộc: CPU, RAM của pod, connection pool, consumer lag.
- Thêm vạch đánh dấu mỗi lần deploy để thấy lỗi tăng sau lần nào.

## 2. Vì sao không dùng trung bình?

Trung bình 120 ms có thể che 1% request mất 5 giây. p99 cho thấy những người dùng chậm nhất đang chịu gì.

Request lỗi thường trả rất nhanh, kéo p99 xuống lúc sự cố: vẽ riêng độ trễ của request thành công.

## Câu hỏi nối tiếp

- **Saturation đo thế nào?** Độ dài hàng đợi, thread pool đầy, số request chờ connection.
- **Cảnh báo theo gì?** Theo triệu chứng người dùng thấy, không theo CPU cao; xem [Prometheus, Grafana và SLO](https://steelreed.com/interview/devops/prometheus-grafana-slo-alerting/).
- **Tỉ lệ lỗi 0% mà không ai vào được?** Load balancer chặn trước app, không request thì không lỗi: cảnh báo cả khi rate tụt.
- **Bẫy:** dashboard 60 biểu đồ: lúc sự cố không ai biết nhìn đâu. Vài biểu đồ RED, USE đọc được trong 10 giây.
