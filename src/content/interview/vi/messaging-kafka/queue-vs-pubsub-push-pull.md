---
title: "Queue (point-to-point) và pub/sub khác nhau thế nào? Push và pull? Event, command khác nhau ra sao?"
level: junior
access: free
order: 20
tags: [queue, pub-sub, messaging-patterns]
posts: [message-broker-va-cach-chon]
related: [why-message-broker, kafka-consumer-group-basics, kafka-vs-rabbitmq-choosing-broker]
---

## Trả lời ngắn

Queue: mỗi message được đúng một consumer trong nhóm xử lý, dùng để chia việc. Pub/sub: mỗi subscriber nhận một bản sao của mọi message, dùng để phát sự kiện cho nhiều bên. Push là broker chủ động đẩy cho consumer (RabbitMQ), pull là consumer tự kéo theo tốc độ của mình (Kafka). Command là yêu cầu "hãy làm X" gửi tới một bên; event là thông báo "X đã xảy ra" cho bất kỳ ai quan tâm.

## Giải thích sâu

### Kafka kết hợp cả hai

Trong cùng consumer group, mỗi partition chỉ được một consumer đọc, giống queue. Giữa các group khác nhau, mỗi group đọc toàn bộ topic độc lập, giống pub/sub. Vì message không bị xoá khi đọc, thêm một group mới không ảnh hưởng group cũ.

### Push và pull

| | Push | Pull |
|---|---|---|
| Latency | Thấp, giao ngay | Phụ thuộc chu kỳ poll (long polling giảm thiểu) |
| Backpressure | Cần prefetch/QoS để không làm ngập consumer | Tự nhiên: consumer chậm thì kéo chậm |
| Batch | Khó hơn | Dễ, kéo nhiều record một lần |
| Ví dụ | RabbitMQ (`basic.qos` prefetch) | Kafka `poll()`, SQS |

### Event, command, response

- Command (`ChargePayment`): một người nhận, người gửi mong việc được làm, có thể bị từ chối. Đặt tên dạng mệnh lệnh.
- Event (`PaymentCharged`): sự thật đã xảy ra, không thể từ chối, nhiều người nhận, producer không phụ thuộc ai nghe. Đặt tên thì quá khứ.
- Response/reply: kết quả trả về cho một command, thường qua reply queue với correlation id.

Dùng event giúp giảm coupling; nhưng nếu một service phát event rồi thực chất "chờ" bên kia làm, đó là command trá hình.

## Mẹo trả lời / Câu hỏi nối tiếp

- Hỏi tiếp: event nên chứa gì? Đủ dữ liệu để consumer không phải gọi ngược (event-carried state) hay chỉ id (notification)? Nêu đánh đổi kích thước và coupling.
- Ý Senior: phân biệt rõ giúp chọn topic/queue và quyền sở hữu schema.
- **Hiểu lầm thường gặp:** Kafka chỉ là pub/sub. Consumer group biến nó thành work queue trong từng group.
