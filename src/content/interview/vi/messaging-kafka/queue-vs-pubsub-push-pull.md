---
title: "Queue (point-to-point) và pub/sub khác nhau thế nào? Push và pull? Event, command khác nhau ra sao?"
level: junior
access: free
order: 120
subtopic: messaging-basics
tags: [queue, pub-sub, messaging-patterns]
posts: [message-broker-va-cach-chon]
related: [why-message-broker, kafka-consumer-group-basics, kafka-vs-rabbitmq-choosing-broker]
quiz:
  question: "Event `OrderPlaced` phải tới service email, kho và analytics, mỗi service xử lý đủ mọi event. Trong Kafka cấu hình thế nào?"
  options:
    - "Ba service dùng chung một `group.id`"
    - "Tạo ba partition, mỗi service đọc một partition"
    - "Mỗi service dùng một `group.id` riêng"
    - "Gửi event ba lần, mỗi lần với một key khác"
  answer: 2
  why: "Kafka là queue trong một group và pub/sub giữa các group: mỗi group nhận đủ mọi event. Chung một group thì ba service chia nhau partition, mỗi event chỉ tới một service."
---

## Trả lời ngắn

**Queue**: mỗi message **chỉ một consumer** xử lý, để **chia việc**; **pub/sub**: **mỗi subscriber nhận một bản**, để **phát sự kiện**. **Push** là broker đẩy (RabbitMQ), **pull** là consumer tự kéo (Kafka); **command** là "hãy làm X", **event** là "X đã xảy ra".

```mermaid
flowchart TD
  E["Event OrderPlaced"] --> T["Topic orders"]
  T -->|"pub/sub giữa các group"| G1["Group inventory"]
  T --> G2["Group email"]
  G1 -->|"queue trong group"| C1["Chỉ một consumer nhận"]
```

**3 ý phải nói:**

1. **Queue chia việc**, **pub/sub phát cho nhiều bên**; Kafka là **queue trong một group, pub/sub giữa các group**.
2. **Push** latency thấp nhưng cần prefetch; **pull** có **backpressure tự nhiên**: chậm thì kéo chậm.
3. **Command** (một người nhận, có thể bị từ chối) khác **event** (sự thật đã xảy ra, nhiều người nhận): quyết định topic/queue và ai sở hữu schema.

## 1. Kafka là queue hay pub/sub?

**Cả hai.**

- **Trong một consumer group**: mỗi partition chỉ một consumer đọc, giống **queue**.
- **Giữa các group**: mỗi group đọc toàn bộ topic độc lập, giống **pub/sub**.
- Message không bị xoá khi đọc, nên **thêm group mới không ảnh hưởng group cũ**.

## 2. Push và pull khác nhau thế nào?

| Tiêu chí | Push | Pull |
|---|---|---|
| Latency | Thấp, giao ngay | Theo chu kỳ poll (long polling giảm bớt) |
| Backpressure | Cần prefetch/QoS để không làm ngập consumer | Tự nhiên: chậm thì kéo chậm |
| Batch | Khó hơn | Dễ, kéo nhiều record một lần |
| Ví dụ | RabbitMQ (`basic.qos` prefetch) | Kafka `poll()`, SQS |

## 3. Command, event, response khác gì?

| Loại | Ví dụ | Đặc điểm |
|---|---|---|
| Command | `ChargePayment` | Một người nhận, mong việc được làm, có thể bị từ chối; tên dạng mệnh lệnh |
| Event | `PaymentCharged` | Sự thật đã xảy ra, không từ chối được, nhiều người nhận; tên thì quá khứ |
| Response | Kết quả của command | Thường qua reply queue với correlation id |

Event giảm coupling; nhưng service phát event rồi thực chất **"chờ" bên kia làm** thì đó là **command trá hình**.

## Câu hỏi nối tiếp

- **Event nên chứa gì?** Đủ dữ liệu để consumer khỏi gọi ngược (event-carried state), hay chỉ id (notification)? Đánh đổi giữa kích thước và coupling.
- **Long polling giúp gì?** Giảm số request rỗng và latency của pull.
- **Bẫy:** "Kafka chỉ là pub/sub." Consumer group biến nó thành work queue trong từng group.
