---
title: "Prometheus kéo metric thế nào? Cardinality cao là gì và vì sao làm sập Prometheus?"
level: mid
access: pro
order: 830
subtopic: sre
tags: [prometheus, observability, metrics]
posts: [spring-boot-actuator-va-giam-sat-production]
related: [golden-signals-red-use, promql-rate-irate-histogram-quantile, prometheus-grafana-slo-alerting]
quiz:
  question: "Dev thêm nhãn `user_id` vào metric `http_requests_total` cho dễ debug. Hệ thống có 2 triệu user. Chuyện gì xảy ra?"
  options:
    - "Không sao, Prometheus nén tốt"
    - "Chỉ tốn thêm vài MB"
    - "Số time series bùng lên hàng triệu, Prometheus ngốn RAM, chậm hoặc OOM"
    - "Prometheus tự bỏ nhãn đó"
  answer: 2
  why: "Mỗi tổ hợp giá trị nhãn là một time series riêng, giữ trong RAM. Nhãn không giới hạn giá trị (user_id, email, URL thật) nhân số series lên hàng triệu."
  wrong:
    - "Nén chỉ giảm dung lượng sample. Mỗi series vẫn cần chỗ trong index và trong RAM."
    - "Mỗi series tốn bộ nhớ riêng; 2 triệu user nhân với các nhãn khác là hàng GB, không phải vài MB."
    - "Prometheus giữ mọi nhãn nhận được. Muốn bỏ phải tự viết `metric_relabel_configs`."
---

## Trả lời ngắn

Prometheus **kéo** metric: định kỳ gọi `/metrics` của từng target (Spring Boot: `/actuator/prometheus`). **Cardinality** là số time series; nhãn **không giới hạn** làm nổ RAM.

| Nhãn | Số giá trị | Ổn? |
|---|---|---|
| `method`, `status` | vài chục | ổn |
| `uri="/orders/{id}"` | vài chục | ổn |
| `uri="/orders/123"` | vô hạn | không |
| `user_id`, `email`, `trace_id` | vô hạn | không |

**3 ý phải nói:**

1. Pull nên biết ngay target chết (`up == 0`).
2. Mỗi tổ hợp nhãn là một series.
3. Nhãn chỉ dùng giá trị có giới hạn.

## 1. Pull khác push?

Như giáo viên điểm danh: bạn nào không trả lời là biết vắng. Push thì chờ học sinh tự báo; im lặng không biết là nghỉ hay quên.

- Pull: dễ biết target chết, thử bằng `curl /metrics` được.
- Job chạy vài giây không kịp bị scrape: dùng Pushgateway hoặc OpenTelemetry đẩy lên.

## 2. Tìm và chặn cardinality cao

```promql
topk(10, count by (__name__) ({__name__=~".+"}))
```

- Query trên tìm metric nhiều series nhất, rồi xem nhãn nào gây ra.
- Sửa ở app: dùng URI template; cắt nhãn bằng `metric_relabel_configs`.
- Đặt `sample_limit` cho mỗi job để một app lỗi không kéo sập cả Prometheus; vượt ngưỡng là hỏng cả lần scrape (`up == 0`), không cắt bớt.

## Câu hỏi nối tiếp

- **Lưu metric lâu dài?** Prometheus chỉ lưu ngắn hạn trên đĩa; dài hạn dùng Thanos, Mimir hoặc VictoriaMetrics.
- **Muốn debug theo user?** Đưa `user_id` vào log và trace, không vào metric.
- **Prometheus OOM sau một bản release?** Nhãn mới chứa URL thô, số series tăng vọt: tìm bằng `topk`, cắt nhãn, sửa app.
- **Bẫy:** "Prometheus chết vì scrape nhiều target." Thường do số series, không phải số target.
