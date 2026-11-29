---
title: "Queue (point-to-point) và pub/sub khác nhau thế nào? Push và pull? Event, command khác nhau ra sao?"
level: junior
access: free
order: 120
subtopic: messaging-basics
tags: [queue, pub-sub, messaging-patterns]
posts: [message-broker-va-cach-chon]
related: [why-message-broker, kafka-consumer-group-basics, kafka-vs-rabbitmq-choosing-broker]
---

## Trả lời ngắn

**Queue**: mỗi message được **đúng một consumer** trong nhóm xử lý, dùng để **chia việc**. **Pub/sub**: **mỗi subscriber nhận một bản sao** của mọi message, dùng để **phát sự kiện** cho nhiều bên. **Push**: broker chủ động đẩy cho consumer (RabbitMQ). **Pull**: consumer tự kéo theo tốc độ của mình (Kafka). **Command** là "hãy làm X" gửi tới một bên; **event** là "X đã xảy ra" cho ai quan tâm.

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

## Tóm tắt

- Queue chia việc; pub/sub phát cho nhiều bên.
- Kafka: queue trong group, pub/sub giữa các group.
- Push latency thấp; pull có backpressure tự nhiên.
- Command: "hãy làm"; event: "đã xảy ra".
- Phân biệt rõ để chọn topic/queue và người sở hữu schema.

## Câu hỏi nối tiếp

- **Event nên chứa gì?** Đủ dữ liệu để consumer khỏi gọi ngược (event-carried state), hay chỉ id (notification)? Đánh đổi giữa kích thước và coupling.
- **Long polling giúp gì?** Giảm số request rỗng và latency của pull.
- **Bẫy:** "Kafka chỉ là pub/sub." Consumer group biến nó thành work queue trong từng group.
