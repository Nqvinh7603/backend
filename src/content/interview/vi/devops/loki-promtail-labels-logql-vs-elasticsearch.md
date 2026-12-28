---
title: "Loki và Promtail khác Elasticsearch thế nào? LogQL cơ bản và bẫy label cardinality là gì?"
level: mid
order: 740
subtopic: observability
access: pro
tags: [loki, promtail, logging, logql, observability]
posts: [observability-stack-prometheus-grafana-loki-tempo-hay-efk, logging-tap-trung-elk-va-structured-log]
related: [centralized-logging-elk-architecture, efk-kubernetes-fluent-bit-multiline-backpressure, prometheus-pull-model-cardinality]
quiz:
  question: "Team thêm label `user_id` vào mọi dòng log gửi lên Loki để dễ lọc theo người dùng. Vài ngày sau Loki chậm và tốn RAM. Vì sao?"
  options:
    - "Loki không hỗ trợ label dạng số"
    - "Promtail gửi log trùng lặp khi có label mới"
    - "Loki phải đánh index full-text cho mọi label"
    - "Mỗi giá trị `user_id` tạo một stream riêng: hàng triệu stream nhỏ làm index và bộ nhớ phình to"
  answer: 3
  why: "Loki tách stream theo tổ hợp label. Label có hàng triệu giá trị tạo hàng triệu stream nhỏ, chunk vụn. Giá trị như vậy để trong nội dung log rồi lọc bằng `|=` hoặc `| json`."
  wrong:
    - "Giá trị label trong Loki là chuỗi, chứa số hay chữ đều được; vấn đề là có quá nhiều giá trị khác nhau."
    - "Label mới không làm Promtail gửi trùng; mỗi dòng vẫn gửi một lần, chỉ rơi vào stream khác."
    - "Loki không index nội dung log, chỉ index label; full-text index là cách của Elasticsearch."
---

## Trả lời ngắn

Elasticsearch index toàn bộ nội dung log nên tìm nhanh mà tốn máy. Loki chỉ index vài label, nội dung nén trên object storage nên rẻ.

| | Elasticsearch | Loki |
|---|---|---|
| Index | full-text mọi trường | chỉ label (app, namespace, level) |
| Lưu trữ | đĩa SSD của cluster | object storage (S3, GCS), rẻ |
| Tìm chữ hiếm trong 30 ngày | nhanh | chậm (quét chunk) |
| Agent | Fluent Bit, Logstash | Grafana Alloy (Promtail đã hết hỗ trợ) |

**3 ý phải nói:**

1. Loki index label, không index nội dung.
2. Giá trị nhiều (`user_id`) để trong log.
3. Lọc label trước, lọc chữ sau.

## 1. Label `user_id` tạo quá nhiều stream Loki

Truy vấn trên Grafana timeout, ingester ngốn RAM, log của Loki báo vượt giới hạn số stream. Thay đổi gần nhất là label `user_id` trong cấu hình agent, thêm vào để lọc theo người dùng.

Loki gom log thành stream theo tổ hợp label. App có 3 pod và 4 level thì nhiều nhất 12 stream. Thêm `user_id` với 100.000 người dùng, con số đó có thể lên 1.200.000, mỗi stream chỉ có vài dòng nên nén kém và index phình ra.

Cách sửa là bỏ label đó, để `user_id` trong dòng log JSON rồi lọc lúc truy vấn. Label chỉ nên có ít giá trị, như app, namespace, level.

## 2. Truy vấn LogQL: chọn stream, lọc nội dung

```logql
{namespace="prod", app="order-api"} |= "timeout"            # chọn stream, lọc chữ
{app="order-api"} | json | status >= 500                     # parse JSON, lọc theo trường
{app="order-api"} | json | user_id = "42"                    # giá trị nhiều nằm trong log
sum by (app) (rate({namespace="prod"} |= "ERROR" [5m]))      # số lỗi mỗi giây, ra metric
```

Phần `{...}` chọn stream bằng index, nên càng hẹp thì càng ít dữ liệu phải đọc. Vì vậy `{namespace="prod"} |= "abc"` trên 7 ngày rất chậm: nó đọc log của mọi app trong prod. Thêm `app` và rút ngắn thời gian trước đã.

## Câu hỏi nối tiếp

- **Khi nào vẫn chọn Elasticsearch?** Khi phải tìm chữ bất kỳ thật nhanh trên lượng lớn, hoặc team bảo mật, kiểm toán cần tổng hợp phức tạp.
- **Promtail còn dùng không?** Không, nó hết hỗ trợ từ 02/03/2026. Chuyển sang Grafana Alloy bằng `alloy convert`.
- **Bẫy:** Thấy Loki rẻ rồi gắn label thoải mái thì mất luôn cái rẻ đó. Xem thêm [log tập trung cho hàng trăm service](https://steelreed.com/interview/devops/centralized-logging-elk-architecture/).
