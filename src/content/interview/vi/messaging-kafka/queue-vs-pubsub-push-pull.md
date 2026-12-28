---
title: "Queue (point-to-point) và pub/sub khác nhau thế nào? Push và pull? Event, command khác nhau ra sao?"
level: junior
access: free
order: 120
subtopic: messaging-basics
tags: [queue, pub-sub, messaging-patterns, rabbitmq]
posts: [message-broker-va-cach-chon, rabbitmq-exchange-queue-routing]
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
  wrong:
    - "Chung một group thì ba service chia nhau partition, mỗi event chỉ tới một trong ba."
    - "Mỗi partition chứa một phần event khác nhau. Mỗi service đọc một partition thì chỉ thấy khoảng một phần ba."
    - "Key chỉ quyết định record vào partition nào, không quyết định ai đọc. Gửi ba lần chỉ tạo ra ba bản trùng."
---

## Trả lời ngắn

Với queue, mỗi message chỉ một consumer xử lý, để chia việc. Với pub/sub, mỗi subscriber nhận một bản, để báo tin. Kafka làm cả hai: chia việc trong một group, phát đủ cho từng group.

```mermaid
flowchart LR
  subgraph Q["Queue: một message, một consumer"]
    J["Queue jobs"] -->|"push m1"| W1["Worker 1"]
    J -->|"push m2"| W2["Worker 2"]
  end
  subgraph S["Pub/sub: mỗi group một bản"]
    T["Topic OrderPlaced: P0, P1"] -->|"pull P0"| E1["Group email: consumer 1"]
    T -->|"pull P1"| E2["Group email: consumer 2"]
    T -->|"pull P0, P1"| K["Group kho"]
  end
```

**3 ý phải nói:**

1. Queue chia việc, pub/sub phát tin.
2. Pull có sẵn cơ chế tự hãm.
3. Command khác event.

## 1. Mỗi service cần một `group.id` riêng

Đơn đã trừ kho mà khách không nhận được email. Cấu hình cho thấy service email, kho và analytics khai chung một `group.id`. Kafka coi cả ba là cùng một nhóm nên chia partition cho chúng, và mỗi event `OrderPlaced` chỉ tới một service. Đơn nào rơi vào partition của kho thì service email không thấy.

Cho mỗi service một `group.id` riêng thì group nào cũng đọc đủ event. Muốn service email chạy nhanh hơn thì thêm instance cùng `group.id`, chúng tự chia partition với nhau.

## 2. Push, pull và backpressure

RabbitMQ thường đẩy (push) message ngay khi có, nên độ trễ thấp. Consumer chậm thì message dồn sang nó, bạn phải đặt giới hạn prefetch.

Consumer Kafka tự kéo (pull) về. Xử lý chậm thì nó gọi `poll()` thưa đi, phần còn lại nằm yên trên broker, nên có sẵn backpressure.

## 3. Phân biệt command và event

`ChargePayment` là command: nhờ đúng một bên làm việc, và bên đó có thể từ chối. Nó hợp với queue, bên nhận sở hữu schema.

`OrderPlaced` là event: việc đã xảy ra, ai quan tâm thì nghe. Nó hợp với pub/sub, bên phát sở hữu schema.

## Câu hỏi nối tiếp

- **Event nên chứa gì?** Đủ dữ liệu để consumer khỏi gọi ngược, hoặc chỉ id cho gọn nhưng phụ thuộc bên phát nhiều hơn.
- **Có cần gửi event ba lần cho ba service không?** Không, mỗi group tự đọc đủ. Gửi ba lần chỉ tạo bản trùng.
- **Bẫy:** Trả lời Kafka chỉ là pub/sub thì thiếu một nửa. Người hỏi sẽ vặn ngay vì sao thêm instance cùng group lại chia được tải.
