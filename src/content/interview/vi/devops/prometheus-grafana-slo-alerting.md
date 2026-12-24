---
status: hidden
title: "Giám sát Spring Boot bằng Prometheus và Grafana thế nào? SLI, SLO là gì, nên cảnh báo theo cái gì?"
level: mid
access: pro
order: 850
subtopic: sre
tags: [observability, prometheus, grafana, micrometer, slo]
posts: [spring-boot-actuator-va-giam-sat-production, logging-tap-trung-elk-va-structured-log]
related: [logs-metrics-traces-incident-debug, kubernetes-hpa-autoscaling-spring-boot, aws-cloudwatch-logs-metrics-alarms]
quiz:
  question: "Team cảnh báo khi CPU > 80%. Đêm nào cũng bị gọi dậy dù khách không thấy lỗi. Nên đổi thế nào?"
  options:
    - "Nâng ngưỡng lên 95% để ít cảnh báo hơn"
    - "Tắt cảnh báo ban đêm, sáng ra xem dashboard"
    - "Thêm cảnh báo RAM và disk cho đủ bộ"
    - "Cảnh báo theo SLO: tỉ lệ lỗi, độ trễ mà người dùng thấy"
  answer: 3
  why: "Cảnh báo phải theo triệu chứng người dùng thấy (lỗi, chậm) so với SLO. CPU cao mà khách không bị ảnh hưởng thì để trên dashboard, không gọi người dậy."
  wrong:
    - "Vẫn là cảnh báo theo tài nguyên: CPU 95% có thể vô hại, còn khách gặp lỗi lúc CPU thấp thì không ai được báo."
    - "Sự cố thật ban đêm sẽ không ai biết tới sáng; cảnh báo sai thì sửa cảnh báo, không tắt nó."
    - "Thêm cảnh báo tài nguyên chỉ thêm tiếng ồn cùng loại, vẫn không cho biết khách có bị ảnh hưởng không."
---

## Trả lời ngắn

**Micrometer** đo, **Actuator** mở `/actuator/prometheus`, **Prometheus** kéo về, **Grafana** vẽ. **SLI** là số đo trải nghiệm, **SLO** là mục tiêu (99,9%/30 ngày). Cảnh báo theo **SLO**, không theo CPU.

```mermaid
flowchart TD
  A["Spring Boot<br/>Micrometer"] -->|"/actuator/prometheus"| P["Prometheus<br/>scrape 15–30s"]
  P --> G["Grafana dashboard"]
  P --> AM["Alertmanager<br/>theo SLO"]
```

**3 ý phải nói:**

1. Prometheus kéo, app không đẩy.
2. SLO 99,9% = được lỗi 0,1%.
3. Cảnh báo triệu chứng, không nguyên nhân.

## 1. Bật metric trong Spring Boot thế nào?

Thêm `micrometer-registry-prometheus`, rồi mở endpoint:

```properties
management.endpoints.web.exposure.include=health,prometheus
# xuất bucket histogram để Prometheus tính được p99
management.metrics.distribution.percentiles-histogram.http.server.requests=true
```

Metric có sẵn: `http_server_requests_seconds` (độ trễ, status), JVM heap, GC, pool HikariCP.

## 2. SLI, SLO, error budget là gì?

Giống cam kết giao hàng: "99,9% đơn tới đúng hẹn mỗi tháng". 0,1% còn lại là **error budget** (phần lỗi được phép).

| | Ví dụ |
| --- | --- |
| SLI | tỉ lệ request trả 2xx/4xx dưới 300 ms |
| SLO | 99,9% trong 30 ngày |
| Error budget | ~43 phút lỗi mỗi tháng |

## 3. Cảnh báo theo cái gì?

- **Gọi người dậy**: budget cháy nhanh (burn rate cao), ví dụ tỉ lệ lỗi cả 1 giờ lẫn 5 phút đều gấp 14,4 lần mức cho phép.
- **Tạo ticket**: budget cháy chậm trong vài ngày.
- CPU, RAM, GC: để trên dashboard, dùng khi điều tra.
- App chết hẳn thì không có series 5xx, tỉ lệ lỗi trông vẫn đẹp: đo thêm tại load balancer hoặc probe từ ngoài.

## Câu hỏi nối tiếp

- **Label nào không được đặt?** `userId`, URL thô: số chuỗi thời gian nổ tung (cardinality).
- **Job batch chạy xong tắt, Prometheus kéo không kịp?** Đẩy qua Pushgateway hoặc OTLP.
- **Alert tỉ lệ lỗi kêu mỗi đêm?** Đêm ít request, một lỗi đã vượt ngưỡng: dùng burn rate cửa sổ dài, đặt số request tối thiểu.
- **Bẫy:** "Lấy trung bình độ trễ là đủ." Trung bình giấu đuôi chậm; nhìn p95, p99.
