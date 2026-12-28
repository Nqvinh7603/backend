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

RED dùng cho service: Rate, Errors, Duration. USE dùng cho tài nguyên như CPU, disk, pool: Utilization, Saturation, Errors. Bốn golden signals của Google là latency, traffic, errors, saturation, tức RED cộng thêm độ nghẽn.

| Cách đo | Gồm | Ví dụ |
|---|---|---|
| RED | Rate, Errors, Duration | req/s, % 5xx, p99 |
| USE | Utilization, Saturation, Errors | CPU 80%, hàng chờ, lỗi disk |
| Golden signals | latency, traffic, errors, saturation | tổng hợp cho service |

**3 ý phải nói:**

1. RED nhìn từ người dùng.
2. USE tìm chỗ nghẽn tài nguyên.
3. Dùng percentile, không dùng trung bình.

## 1. Khách báo thanh toán chậm, nhìn vào đâu

Nhìn hàng RED trước để biết có chậm thật không, rồi mới xuống hàng USE tìm chỗ nghẽn. Ví dụ p99 tăng, CPU thấp nhưng connection pool đã kín: request đang chờ connection, thêm CPU không giúp gì. Dashboard đầu tiên vì vậy gồm:

- Hàng trên, RED của API: request mỗi giây, phần trăm lỗi 5xx, p95, p99.
- Hàng dưới, USE của thứ API dựa vào: CPU, RAM của pod, connection pool, consumer lag.
- Vạch dọc ở mỗi lần deploy, để thấy lỗi tăng từ bản nào.

## 2. Trung bình 120 ms che mất hai request 5 giây

Lấy 100 request: 98 cái mất 20 ms, 2 cái mất 5 giây. Trung bình khoảng 120 ms, trông vẫn đẹp, còn p99 là 5 giây.

p99 cũng có lúc đánh lừa. Request lỗi hay trả về rất nhanh, nên giữa sự cố p99 có thể tụt xuống. Hãy vẽ riêng độ trễ của request thành công.

## Câu hỏi nối tiếp

- **Saturation đo thế nào?** Độ dài hàng đợi, số request chờ connection, thread pool đầy.
- **Cảnh báo theo gì?** Theo triệu chứng người dùng thấy, không theo CPU cao; xem [Prometheus, Grafana và SLO](https://steelreed.com/interview/devops/prometheus-grafana-slo-alerting/).
- **Tỉ lệ lỗi 0% mà không ai vào được?** Request bị chặn ở load balancer nên app không thấy lỗi nào. Cần cảnh báo cả khi rate tụt.
- **Bẫy:** Dồn 60 biểu đồ vào một dashboard. Lúc sự cố không ai biết nhìn đâu.
