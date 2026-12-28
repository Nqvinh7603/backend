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

Prometheus kéo metric: định kỳ gọi `/metrics` của từng target (Spring Boot: `/actuator/prometheus`). Cardinality là số time series; một nhãn không giới hạn giá trị là đủ làm nổ RAM.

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

## 1. Kéo metric và phát hiện target chết

Theo lịch, Prometheus gửi `GET /actuator/prometheus` tới từng pod và nhận về một trang text. Pod nào không trả lời thì `up` của nó thành 0, cảnh báo được ngay. Nếu app tự đẩy metric, lúc im lặng khó biết nó đã chết hay chưa gửi. Bạn cũng `curl` được URL đó để kiểm.

Job chạy vài giây rồi tắt thì đẩy qua Pushgateway hoặc OpenTelemetry.

## 2. Nhãn `user_id` làm tăng cardinality

Metric đang có 4 method và 5 status thì nhiều nhất 20 series. Thêm nhãn `user_id` với 2 triệu user, trần lên 40 triệu. Mỗi series đang hoạt động đều chiếm chỗ trong RAM và index, nên Prometheus chậm dần rồi OOM.

## 3. Tìm metric nhiều series bằng `topk`

```promql
topk(10, count by (__name__) ({__name__=~".+"}))
```

Lấy metric đứng đầu, xem nhãn nào phình rồi sửa ở app: bỏ nhãn đó, URL thì ghi template `/orders/{id}`. Chờ release thì chặn tạm cả metric bằng `metric_relabel_configs` với `action: drop`.

Đặt thêm `sample_limit` cho mỗi job: app vượt ngưỡng thì hỏng cả lần scrape (`up == 0`), Prometheus vẫn sống.

## Câu hỏi nối tiếp

- **Lưu metric lâu dài ở đâu?** Dùng Thanos, Mimir hoặc VictoriaMetrics.
- **Muốn debug theo user thì sao?** Đưa `user_id` vào log và trace.
- **Prometheus OOM ngay sau một bản release?** Nghi nhãn mới chứa URL thô. Chạy `topk` ở trên, chặn metric đó rồi sửa app.
- **Bẫy:** Prometheus hết RAM mà chỉ bớt target thì thường không ăn thua. Một app nhiều series cũng đủ làm nó sập.
