---
title: "Kafka và RabbitMQ khác nhau về bản chất thế nào, và bạn chọn message broker theo tiêu chí nào?"
level: mid
access: pro
order: 140
subtopic: messaging-basics
tags: [kafka, rabbitmq, broker-selection]
posts: [message-broker-va-cach-chon, giao-tiep-realtime-va-message-broker, kafka-vs-rabbitmq-khi-nao-chon, rabbitmq-exchange-queue-routing]
related: [why-message-broker, queue-vs-pubsub-push-pull, kafka-topic-partition-offset]
quiz:
  question: "Một service mới cần đọc lại toàn bộ event 7 ngày qua để dựng lại dữ liệu của nó. Broker nào hợp và vì sao?"
  options:
    - "Kafka, vì giữ message theo retention và cho đọc lại từ offset cũ"
    - "RabbitMQ, vì exchange route được tới queue mới tạo"
    - "RabbitMQ, vì broker đẩy message cho consumer nhanh hơn"
    - "Kafka, vì nó xoá message ngay sau khi consumer ack"
  answer: 0
  why: "Kafka là distributed log: đọc không xoá, nên consumer mới tua lại được. RabbitMQ xoá message sau ack, queue mới chỉ nhận message đến sau khi được bind."
  wrong:
    - "Đúng là exchange route được tới queue mới, nhưng queue đó chỉ nhận message đến sau khi bind. Event 7 ngày qua đã bị xoá sau ack."
    - "Đẩy nhanh hay chậm không liên quan. Message cũ trong RabbitMQ đã bị xoá sau ack nên không còn gì để đọc lại."
    - "Chọn Kafka là đúng, nhưng lý do thì ngược: Kafka không xoá khi đọc, nhờ vậy mới tua lại được."
---

## Trả lời ngắn

**Kafka** là **log phân tán**: giữ message theo retention, consumer tự nhớ offset nên **đọc lại được**. **RabbitMQ** là **hàng đợi thông minh**: broker routing qua exchange, **đẩy** cho consumer và **xoá sau ack**.

```mermaid
flowchart TB
  subgraph R["RabbitMQ: xoá sau ack"]
    RP["Producer"] -->|"key order.created"| RX["Exchange orders"]
    RX -->|"binding order.*"| RQ["Queue billing"]
    RQ -->|"push"| RC["Consumer"]
    RC -.->|"ack: message bị xoá"| RQ
  end
  subgraph K["Kafka: giữ theo retention"]
    KP["Producer"] -->|"append"| KL["orders P0: offset 0..41"]
    KL -->|"pull, offset 41"| KB["Group billing"]
    KL -->|"đọc lại từ 0"| KA["Group analytics mới"]
  end
  RC ~~~ KP
```

**3 ý phải nói:**

1. Kafka đọc lại được, RabbitMQ xoá sau ack.
2. Chọn theo ngữ nghĩa trước.
3. Có thể dùng cả hai.

## 1. Hai mô hình khác nhau thế nào?

Dễ nhớ: RabbitMQ là **hộp thư** (lấy thư ra là hết), Kafka là **sổ cái** (ghi mãi, ai cũng đọc lại được).

| | Kafka | RabbitMQ |
|---|---|---|
| Lưu trữ | log, giữ theo retention | queue, xoá sau ack |
| Giao | consumer kéo (pull) | broker đẩy (push) |
| Đọc lại | có, theo offset | không (trừ RabbitMQ Streams) |
| Routing | theo topic, key | exchange: direct, topic, fanout |

## 2. Chọn theo thứ tự nào?

1. **Ngữ nghĩa**: cần đọc lại, nhiều nhóm đọc độc lập? Hay cần routing, ưu tiên, task queue?
2. Độ bền, thứ tự, quy mô.
3. Cuối cùng mới là đội có vận hành được không.

Service mới cần dựng lại dữ liệu từ event 7 ngày qua: Kafka làm được sẵn, còn queue RabbitMQ mới chỉ nhận message đến sau khi được bind.

## Câu hỏi nối tiếp

- **SQS, Pulsar ở đâu?** SQS không cần vận hành nhưng thứ tự chỉ có ở FIFO queue; Pulsar tách lưu trữ khỏi xử lý.
- **Biện minh lựa chọn thế nào?** Nêu chi phí đổi broker về sau, đừng chỉ nói "Kafka nhanh hơn".
- **Bẫy:** "RabbitMQ không bền." Quorum queue với publisher confirm vẫn bền; khác biệt là mô hình, không phải độ tin cậy.
