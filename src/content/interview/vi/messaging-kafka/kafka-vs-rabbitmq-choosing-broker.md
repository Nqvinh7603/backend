---
title: "Kafka và RabbitMQ khác nhau về bản chất thế nào, và bạn chọn message broker theo tiêu chí nào?"
level: mid
access: free
order: 140
subtopic: messaging-basics
tags: [kafka, rabbitmq, broker-selection]
posts: [message-broker-va-cach-chon, giao-tiep-realtime-va-message-broker]
related: [why-message-broker, queue-vs-pubsub-push-pull, kafka-topic-partition-offset]
quiz:
  question: "Một service mới cần đọc lại toàn bộ event 7 ngày qua để dựng lại dữ liệu của nó. Broker nào hợp và vì sao?"
  options:
    - "Kafka, vì giữ message theo retention và cho đọc lại từ offset cũ"
    - "RabbitMQ, vì exchange định tuyến được tới queue mới tạo"
    - "RabbitMQ, vì broker đẩy message cho consumer nhanh hơn"
    - "Kafka, vì nó xoá message ngay sau khi consumer ack"
  answer: 0
  why: "Kafka là distributed log: đọc không xoá, nên consumer mới tua lại được. RabbitMQ xoá message sau ack, queue mới chỉ nhận message đến sau khi được bind."
---

## Trả lời ngắn

**Kafka** là **distributed log**: giữ message theo retention, consumer tự quản offset và **đọc lại được**. **RabbitMQ** là **message queue thông minh**: broker định tuyến qua exchange, **đẩy** cho consumer và **xoá sau ack**.

```mermaid
flowchart TD
  Q{"Cần replay hoặc stream?"} -->|"Có"| K["Kafka"]
  Q -->|"Không"| R{"Routing, ưu tiên, delay?"}
  R -->|"Có"| M["RabbitMQ"]
  R -->|"Không"| V{"Throughput rất lớn?"}
  V -->|"Có"| K
  V -->|"Không"| E["Cái team vận hành được"]
```

**3 ý phải nói:**

1. Kafka: **log bền, pull, replay, throughput lớn**; RabbitMQ: **queue, push, routing linh hoạt, xoá sau ack**.
2. Chọn theo **ngữ nghĩa trước** (replay hay routing), rồi bền/thứ tự, quy mô, cuối cùng là **vận hành**.
3. Có thể **dùng cả hai** cho hai loại việc; dễ nhớ: RabbitMQ là **hộp thư**, Kafka là **sổ cái**.

## 1. Hai mô hình khác nhau thế nào?

| Tiêu chí | Kafka | RabbitMQ |
|---|---|---|
| Mô hình | Log, pull, consumer giữ offset | Queue, push, broker giữ trạng thái |
| Sau khi đọc | Vẫn còn, replay được | Bị xoá sau ack |
| Thứ tự | Theo partition | Theo queue (một consumer) |
| Scale | Partition trên nhiều broker, hàng triệu msg/s | Quorum queue, thường hàng chục nghìn msg/s mỗi queue |
| Routing | Theo topic/key | Exchange direct/topic/fanout/headers |
| Retry/DLQ | Tự làm (retry topic) | Có sẵn dead-letter exchange, TTL |

## 2. Chọn theo thứ tự nào?

1. **Ngữ nghĩa**: cần replay, event sourcing, nhiều team cùng đọc một luồng → Kafka. Cần task queue có routing, priority, ack/requeue từng message → RabbitMQ.
2. **Độ bền và thứ tự**.
3. **Quy mô** throughput và retention.
4. **Năng lực vận hành** và dịch vụ managed sẵn có (MSK, Confluent Cloud, Amazon MQ, SQS/SNS).
5. **Hệ sinh thái**: Kafka Connect, Streams, Debezium.

## 3. Ví dụ hệ thống xử lý đơn hàng?

- **Kafka** làm xương sống sự kiện: `OrderPlaced` cho nhiều service, audit, replay.
- **RabbitMQ hoặc SQS** cho tác vụ lệnh từng việc: gửi email, tạo PDF.
- **Lưu lượng thấp, một team**: bảng job trong DB với `SKIP LOCKED` có khi là đủ.

## Câu hỏi nối tiếp

- **Redis Streams, Pulsar, SQS ở đâu?** Pulsar tách compute/storage; SQS không cần vận hành nhưng thứ tự chỉ có ở FIFO queue.
- **Biện minh lựa chọn thế nào?** Nêu chi phí đổi broker về sau (client, semantics, monitoring); đừng trả lời chỉ "Kafka nhanh hơn".
- **Bẫy:** "RabbitMQ không bền." Quorum queue với publisher confirm vẫn bền; khác biệt là mô hình, không phải độ tin cậy.

::::deep[Khái niệm cốt lõi của mỗi bên, và thay đổi ở các bản mới]
**RabbitMQ** (AMQP): producer gửi vào **exchange**, exchange dựa vào **routing key** và **binding** để đẩy vào **queue**; consumer xử lý xong gửi **ack**, broker mới xoá. Consumer chết trước khi ack thì message được giao lại; message bị từ chối nhiều lần đi sang **dead-letter exchange**. Exchange có bốn kiểu: direct, topic, fanout, headers.

**Kafka**: **topic** chia thành **partition**, mỗi partition là log chỉ ghi thêm, có **offset**. Trong một **consumer group**, mỗi partition chỉ giao cho một consumer; mỗi group giữ offset riêng nên cùng một event phục vụ được nhiều service. Message hết **retention** thì xoá, bất kể đã đọc hay chưa.

Thay đổi đáng nhắc khi phỏng vấn:

- **Kafka 4.0** (2025) bỏ hẳn ZooKeeper, cluster chạy chế độ **KRaft** (metadata quản lý bằng Raft ngay trong Kafka).
- **RabbitMQ 4.0** bỏ classic mirrored queue; muốn replicate thì dùng **quorum queue**. RabbitMQ cũng có **Streams** (log giữ lại, đọc lại được) từ 3.9, nên ranh giới "chỉ Kafka mới replay được" không còn tuyệt đối.
::::
