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

Kafka là log phân tán: giữ message theo retention, mỗi group nhớ offset riêng nên đọc lại được. RabbitMQ là hàng đợi: broker định tuyến qua exchange, đẩy cho consumer và xoá sau ack.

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

## 1. Đọc lại event cũ trên Kafka và RabbitMQ

Service analytics mới cần event tuần trước. Trên Kafka, nó dùng một group mới và đọc từ offset cũ nhất còn giữ. Retention từ 7 ngày là đủ, `billing` vẫn đọc tiếp ở chỗ của nó.

Trên RabbitMQ, bạn tạo queue mới rồi bind vào exchange, và queue chỉ nhận message tới sau lúc bind. Event tuần trước đã bị xoá khi `billing` ack. Muốn đọc lại phải dùng RabbitMQ Streams.

## 2. Định tuyến bằng exchange của RabbitMQ

RabbitMQ định tuyến gọn hơn. Exchange `direct`, `topic`, `fanout` chọn queue theo routing key, nên đơn hoàn tiền và đơn mới đi hai đường mà consumer không phải tự lọc. Nó cũng có priority và ack từng message, hợp với task queue.

Kafka chỉ chia theo topic và key. Consumer cần một phần nhỏ vẫn phải kéo hết về.

## 3. Tiêu chí chọn message broker

1. Cách dùng message: cần đọc lại và nhiều group độc lập thì Kafka, cần routing và chia việc thì RabbitMQ.
2. Độ bền, thứ tự, quy mô.
3. Đội có vận hành nổi không.

Có cả hai nhu cầu thì chạy cả hai, chịu thêm chi phí vận hành.

## Câu hỏi nối tiếp

- **SQS, Pulsar nằm ở đâu?** SQS không phải vận hành, nhưng chỉ FIFO queue mới giữ thứ tự. Pulsar tách phần lưu trữ khỏi phần phục vụ.
- **Bảo vệ lựa chọn thế nào?** Nói cả chi phí đổi broker về sau; "Kafka nhanh hơn" chưa đủ.
- **Bẫy:** Loại RabbitMQ vì cho rằng nó làm mất message. Quorum queue kèm publisher confirm vẫn bền, nên lý do đó bị bác ngay.
