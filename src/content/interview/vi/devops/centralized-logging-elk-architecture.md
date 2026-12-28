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

App ghi log JSON ra stdout, agent trên mỗi node gom lại, đẩy qua Kafka rồi ghi vào Elasticsearch hoặc Loki. Log cũ xoá theo tuổi.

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

## 1. Một dòng `log.error` đi tới Kibana

`log.error("payment failed")` trong service Order chỉ in một dòng JSON ra stdout. Container runtime ghi nó vào file trên node, Fluent Bit đọc rồi gửi đi:

```text
app (stdout JSON) → Fluent Bit → Kafka → Logstash/Vector → Elasticsearch → Kibana
```

Log hay tăng vọt đúng lúc có sự cố. Elasticsearch ghi không kịp thì log nằm chờ trong Kafka. Nếu app gửi thẳng, kho chậm sẽ kéo app chậm theo hoặc app phải vứt log.

Mọi service dùng cùng tên trường (`service`, `level`, `traceId`, giờ UTC) thì lọc một `traceId` mới ra log của cả chuỗi.

## 2. Đĩa Elasticsearch chạm 95%

Tới mức này Elasticsearch tự chuyển các index trên node đó sang chỉ đọc, vẫn cho xoá. Log mới bị từ chối, nên làm theo thứ tự:

1. Xoá index cũ nhất để có chỗ ghi ngay.
2. Tìm service ghi nhiều nhất, tắt DEBUG, bỏ trường thừa.
3. Đặt vòng đời cho index (ILM): vài ngày đầu ở ổ nhanh, sau đó sang ổ rẻ, xoá sau 7–30 ngày.

## 3. Loki khi chủ yếu lọc theo service

Elasticsearch đánh index cả nội dung nên tìm chữ rất nhanh nhưng tốn đĩa. Loki chỉ index nhãn, nội dung để ở object storage, rẻ hơn nhiều. Đội bạn thường lọc theo service và khoảng giờ thì chọn Loki.

## Câu hỏi nối tiếp

- **Sao không SSH vào máy rồi `grep`?** Quá nhiều pod, mà pod bị xoá là mất log.
- **Đếm lỗi để cảnh báo bằng log?** Nên dùng metric, rẻ và nhanh hơn.
- **Một service bỗng mất log?** Thường do trường sai kiểu nên Elasticsearch từ chối; dùng chung schema, cảnh báo khi bị từ chối.
- **Bẫy:** Giữ mọi log ở ổ nhanh cho chắc thì tốn tiền cho thứ hiếm ai đọc sau vài ngày.
