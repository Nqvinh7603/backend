---
title: "Khi nào service gọi nhau đồng bộ, khi nào bất đồng bộ qua message?"
level: mid
access: pro
order: 210
subtopic: communication
tags: [microservices, messaging, cqrs]
posts: [microservices-ranh-gioi-service, tich-hop-api-ben-thu-ba]
related: [kafka-dual-write-outbox, circuit-breaker-bulkhead-cascading-failure, webhook-handler-security-ordering, queue-vs-pubsub-push-pull]
quiz:
  question: "Luồng đặt hàng gọi đồng bộ nối tiếp 4 service, mỗi service availability 99,9%. Availability của cả luồng khoảng bao nhiêu?"
  options:
    - "99,9%, vì luồng chỉ yếu bằng service yếu nhất"
    - "99,99%, vì bốn service dự phòng cho nhau"
    - "Khoảng 96%, vì mỗi service trừ đi 1%"
    - "Khoảng 99,6%, vì availability nối tiếp nhân với nhau"
  answer: 3
  why: "Chuỗi đồng bộ chỉ chạy khi mọi service cùng sống: 0,999⁴ ≈ 99,6%, thấp hơn từng service. Đó là lý do việc làm sau được nên chuyển sang bất đồng bộ."
  wrong:
    - "Luồng hỏng khi bất kỳ service nào hỏng, nên xác suất lỗi cộng dồn. Kết quả thấp hơn cả service yếu nhất."
    - "Dự phòng cho nhau là khi các bản sao chạy song song. Gọi nối tiếp thì cả bốn phải cùng sống."
    - "Mỗi service chỉ mất 0,1% chứ không phải 1%. Bốn service mất khoảng 0,4%, còn 99,6%."
---

## Trả lời ngắn

Gọi đồng bộ (REST, gRPC) khi bên gọi cần kết quả ngay. Gửi message (Kafka, RabbitMQ) khi việc làm sau được, mất lâu, hoặc nhiều bên cần biết; đổi lại dữ liệu tới trễ.

```mermaid
flowchart TD
  Q["Bên gọi cần kết quả ngay?"] -->|"có, thao tác ngắn"| S["Đồng bộ: REST, gRPC"]
  Q -->|"làm sau được"| A["Bất đồng bộ: Kafka, RabbitMQ"]
  Q -->|"nhiều bên cần biết"| A
  Q -->|"việc dài, bên thứ ba"| W["Queue + webhook, đang xử lý"]
```

**3 ý phải nói:**

1. Chuỗi đồng bộ nhân availability.
2. Async đổi lấy dữ liệu trễ.
3. Việc dài: queue + webhook.

## 1. Chọn đồng bộ hay bất đồng bộ khi đặt hàng

Khi đặt hàng, kiểm tồn kho phải xong ngay, vì hết hàng thì phải báo khách. Email xác nhận trễ mười giây không sao. Việc đầu gọi đồng bộ, việc sau gửi event.

Đừng gọi đồng bộ hết. Bốn service nối tiếp, mỗi cái sống 99,9%, cả luồng còn 0,999⁴ ≈ 99,6%, độ trễ cũng cộng dồn. Với message, bên nhận chết một lúc thì event vẫn chờ trong broker. Đổi lại khách có thể thấy dữ liệu cũ một lát, và consumer phải idempotent.

## 2. Gộp dữ liệu nhiều service bằng read model

Mỗi lần mở màn hình lại gọi bốn service thì availability cũng giảm. Dựng một read model: một service nghe event của cả bốn, lưu sẵn bảng đã gộp và trả bằng một query. Riêng giá và tồn kho thì gọi đồng bộ, có timeout và giá trị dự phòng.

## 3. Xử lý tác vụ lâu bằng queue và webhook

eKYC mất 5–60 giây, giữ request thì tốn thread, load balancer lại hay cắt giữa chừng. Nên lưu yêu cầu, đẩy vào queue rồi trả lời ngay. Worker gọi bên eKYC, kết quả về qua webhook. Màn hình hiện "đang xác minh" và hỏi lại backend định kỳ.

## Câu hỏi nối tiếp

- **Ghi DB xong, chưa kịp publish thì crash?** Dùng transactional outbox: ghi event vào cùng transaction, tiến trình khác gửi sau.
- **Dùng event thì hết phụ thuộc schema chưa?** Chưa. Đổi field vẫn làm hỏng consumer, nên cần version và schema registry.
- **Bẫy:** Chuyển sang message thì lỗi dời sang consumer; thiếu retry với DLQ là chẳng ai biết đơn nào bị rớt.
