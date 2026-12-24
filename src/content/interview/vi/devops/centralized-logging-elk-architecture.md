---
title: "Thiết kế hệ thống log tập trung cho hàng trăm microservice thế nào, và xử lý khi Elasticsearch đầy?"
level: senior
access: pro_only
order: 750
subtopic: observability
tags: [logging, elk, observability, architecture]
posts: [logging-tap-trung-elk-va-structured-log]
related: [logging-levels-stdout-structured, traceid-mdc-request-logging, logs-metrics-traces-incident-debug]
quiz:
  question: "Hàng trăm service ghi log; thỉnh thoảng có đợt log tăng vọt làm Elasticsearch không ghi kịp. Thêm thành phần nào vào luồng để chịu đột biến?"
  options:
    - "Kafka làm buffer bền giữa agent thu log và tầng xử lý"
    - "Cho mỗi app ghi log thẳng vào Elasticsearch qua HTTP"
    - "Ghi log ra file trong container rồi gửi đi lúc rảnh"
    - "Hạ log level xuống DEBUG để thấy rõ hơn lúc quá tải"
  answer: 0
  why: "Kafka giữ log bền khi kho phía sau chậm, nên đợt đột biến không làm mất log. App ghi thẳng vào ES thì ES chậm sẽ kéo app chậm theo và log bị rơi."
  wrong:
    - "Ghi thẳng thì ES chậm là app chậm theo hoặc phải vứt log, đúng vào lúc đột biến."
    - "File trong container mất khi container bị thay, và log đột biến có thể làm đầy đĩa trước khi kịp gửi."
    - "DEBUG sinh nhiều log hơn hẳn, làm đợt tăng vọt nặng thêm."
---

## Trả lời ngắn

App ghi **log JSON ra stdout**, một agent trên mỗi node (Fluent Bit, Vector) thu log, đẩy qua **Kafka** làm bộ đệm, rồi ghi vào **Elasticsearch** hoặc **Loki**. Chi phí kiểm soát bằng **xoá log cũ theo tuổi**.

```mermaid
flowchart TD
  A["App: JSON ra stdout"] --> F["Agent DaemonSet<br/>Fluent Bit, Vector"]
  F --> K["Kafka: buffer bền"]
  K --> P["Xử lý: lọc, che PII"]
  P --> S["ES/OpenSearch hoặc Loki"]
  S --> U["Kibana / Grafana"]
```


**3 ý phải nói:**

1. stdout → agent → Kafka → kho.
2. Kafka chịu đột biến log.
3. Mọi service dùng chung định dạng.

## 1. Luồng dữ liệu trông thế nào?

Giống bưu điện: mỗi nhà bỏ thư vào hộp (stdout), bưu tá gom (agent), thư dồn ở kho trung chuyển khi quá tải (Kafka), rồi mới phân loại vào tủ (Elasticsearch).

```text
app (stdout JSON) → Fluent Bit → Kafka → Logstash/Vector → Elasticsearch → Kibana
```

- **Kafka** giữ log khi kho phía sau chậm; không có nó, đợt log tăng vọt làm mất log hoặc kéo app chậm theo.
- **Định dạng chung**: `service`, `level`, `traceId`, thời gian UTC giống nhau ở mọi service.

## 2. Elasticsearch đầy đĩa thì sao?

1. **Cầm máu**: xoá index cũ nhất; ES tự chuyển sang chỉ đọc khi đĩa đầy 95%.
2. **Giảm đầu vào**: tìm service ghi nhiều nhất, tắt DEBUG, bỏ trường thừa.
3. **Phân tầng theo tuổi**: log mới ở ổ nhanh, log cũ chuyển ổ rẻ, xoá sau 7–30 ngày.

## 3. Khi nào chọn Loki?

Loki chỉ đánh index nhãn (service, thời gian), nội dung lưu ở object storage nên **rẻ hơn nhiều**. Hợp khi chủ yếu lọc theo service và thời gian.

## Câu hỏi nối tiếp

- **Sao không SSH vào máy rồi `grep`?** Nhiều service, nhiều bản; pod chết là log mất theo.
- **Đếm lỗi để cảnh báo bằng log?** Nên dùng metric, rẻ và nhanh hơn.
- **Một service mất log?** Trường sai kiểu nên ES từ chối: dùng chung schema, cảnh báo khi bị từ chối.
- **Bẫy:** "Giữ mọi log ở ổ nhanh cho chắc." Phần lớn log không ai đọc sau vài ngày.
