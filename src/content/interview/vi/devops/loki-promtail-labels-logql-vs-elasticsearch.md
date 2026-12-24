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

**Elasticsearch** index **toàn bộ nội dung** log: tìm nhanh nhưng tốn đĩa, RAM. **Loki** chỉ index **vài label**, nội dung nén trên object storage nên rẻ.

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

## 1. Tình huống: Loki chậm sau một thay đổi nhỏ

- **Triệu chứng:** truy vấn Grafana timeout, ingester tốn RAM, log báo vượt giới hạn số stream.
- **Nguyên nhân:** ai đó thêm label `user_id` trong cấu hình agent gửi log. Mỗi user thành một stream riêng.
- **Sửa:** bỏ label đó, để `user_id` trong log JSON, lọc bằng `| json`.
- **Nói khi phỏng vấn:** "Label chỉ dùng cho giá trị ít, như app, namespace, level."

## 2. LogQL cơ bản

```logql
{namespace="prod", app="order-api"} |= "timeout"            # chọn stream, lọc chữ
{app="order-api"} | json | status >= 500                     # parse JSON, lọc theo trường
{app="order-api"} | json | user_id = "42"                    # giá trị nhiều nằm trong log
sum by (app) (rate({namespace="prod"} |= "ERROR" [5m]))      # số lỗi mỗi giây, ra metric
```

Bộ chọn `{...}` càng hẹp, truy vấn càng nhanh. `{namespace="prod"} |= "abc"` trên 7 ngày là quét gần cả kho.

## Câu hỏi nối tiếp

- **Khi nào vẫn chọn Elasticsearch?** Cần tìm full-text nhanh trên lượng lớn, tổng hợp phức tạp, hoặc log là dữ liệu cho team bảo mật, kiểm toán.
- **Promtail còn dùng không?** Không: Promtail hết hỗ trợ (end of life) từ 02/03/2026. Dùng **Grafana Alloy** (`alloy convert` chuyển cấu hình); Fluent Bit, Vector cũng gửi được vào Loki. Quy tắc label không đổi.
- **Bẫy:** "Loki rẻ nên gắn label thoải mái." Rẻ chỉ khi label ít; xem [log tập trung cho hàng trăm service](https://steelreed.com/interview/devops/centralized-logging-elk-architecture/).
