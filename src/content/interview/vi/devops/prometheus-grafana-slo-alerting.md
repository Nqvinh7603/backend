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

Micrometer đo, Actuator mở `/actuator/prometheus`, Prometheus kéo về, Grafana vẽ. SLI là số đo trải nghiệm, SLO là mục tiêu (99,9% trong 30 ngày). Cảnh báo theo SLO, không theo CPU.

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

## 1. Từ `GET /orders` tới biểu đồ

Mỗi lần `GET /orders` chạy xong, Micrometer cộng 1 vào `http_server_requests_seconds_count` kèm nhãn `status`, và cộng thời gian chạy vào `_sum`. Cứ 15–30 giây Prometheus tới đọc một lần, Grafana query lại để vẽ. App cần thêm `micrometer-registry-prometheus` và mở endpoint:

```properties
management.endpoints.web.exposure.include=health,prometheus
# xuất bucket histogram để Prometheus tính được p99
management.metrics.distribution.percentiles-histogram.http.server.requests=true
```

JVM heap, GC và pool HikariCP cũng có sẵn metric.

## 2. 99,9% cho phép lỗi 43 phút mỗi tháng

Chọn SLI trước, chẳng hạn tỉ lệ request trả 2xx/4xx dưới 300 ms. SLO đặt mục tiêu cho con số đó: 99,9% trong 30 ngày. Phần 0,1% còn lại là error budget, tức 43,2 phút hỏng hoàn toàn trong 43.200 phút của tháng. Budget gần cạn thì dừng release, lo độ ổn định.

## 3. CPU 85% lúc 2 giờ sáng

Khách vẫn đặt hàng bình thường thì để CPU trên dashboard, sáng ra xem. Chỉ gọi người dậy khi budget cháy nhanh: tỉ lệ lỗi trong cả 1 giờ lẫn 5 phút đều gấp 14,4 lần mức cho phép, tức 1,44%. Giữ mức đó một giờ là mất 2% budget cả tháng. Budget cháy chậm vài ngày thì tạo ticket.

App chết hẳn thì không ghi được lỗi 5xx nào, nên đo thêm ở load balancer hoặc probe từ ngoài.

## Câu hỏi nối tiếp

- **Label nào không được đặt?** `userId`, URL thô: số chuỗi thời gian nổ tung (cardinality).
- **Job batch tắt trước khi Prometheus kịp kéo?** Đẩy qua Pushgateway hoặc OTLP.
- **Alert tỉ lệ lỗi kêu mỗi đêm?** Đêm ít request, một lỗi đã vượt ngưỡng. Dùng cửa sổ dài hơn và đặt số request tối thiểu.
- **Bẫy:** Chỉ nhìn độ trễ trung bình thì không thấy nhóm request chậm nhất. Xem p95, p99.
