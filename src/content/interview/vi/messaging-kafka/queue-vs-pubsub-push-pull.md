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

**Queue**: mỗi message **chỉ một consumer** xử lý, để **chia việc**. **Pub/sub**: **mỗi subscriber nhận một bản**, để **phát sự kiện**. Kafka là queue trong một group, pub/sub giữa các group.

```mermaid
flowchart TD
  E["OrderPlaced"] --> G1["Group email"]
  E --> G2["Group kho"]
  E --> G3["Group analytics"]
  G1 --> C1["Các consumer chia partition"]
```

**3 ý phải nói:**

1. Queue chia việc, pub/sub phát tin.
2. Pull có sẵn cơ chế tự hãm.
3. Command khác event.

## 1. Kafka là queue hay pub/sub?

Giống loa phát thanh trong toà nhà: mỗi phòng (group) đều nghe đủ thông báo; trong một phòng, mọi người chia nhau việc được giao.

- Email, kho, analytics cần đủ mọi event: **mỗi service một `group.id`**.
- Chung một group thì ba service chia nhau partition, mỗi event chỉ tới một service.

## 2. Push và pull khác nhau thế nào?

| | Push (RabbitMQ) | Pull (Kafka) |
|---|---|---|
| Ai chủ động | broker đẩy | consumer kéo |
| Độ trễ | thấp | phụ thuộc chu kỳ kéo |
| Consumer chậm | cần giới hạn prefetch | tự kéo chậm lại |

Pull có **backpressure tự nhiên**: chậm thì kéo ít đi. Long polling giảm request rỗng.

## 3. Command và event khác gì?

- **Command**: "hãy làm X", gửi tới **một** bên, có thể bị từ chối.
- **Event**: "X đã xảy ra", sự thật đã rồi, **nhiều** bên nghe.

Khác biệt quyết định dùng queue hay topic, và ai sở hữu schema.

## Câu hỏi nối tiếp

- **Event nên chứa gì?** Đủ dữ liệu để consumer khỏi gọi ngược, hoặc chỉ id; đánh đổi giữa kích thước và phụ thuộc.
- **Gửi event ba lần, mỗi lần một key?** Không cần: mỗi group tự đọc đủ.
- **Bẫy:** "Kafka chỉ là pub/sub." Consumer group biến nó thành hàng đợi chia việc trong từng group.
