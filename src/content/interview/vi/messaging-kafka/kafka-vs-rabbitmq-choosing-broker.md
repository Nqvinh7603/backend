---
title: "Kafka và RabbitMQ khác nhau về bản chất thế nào, và bạn chọn message broker theo tiêu chí nào?"
level: mid
access: free
order: 80
tags: [kafka, rabbitmq, broker-selection]
posts: [message-broker-va-cach-chon, giao-tiep-realtime-va-message-broker]
related: [why-message-broker, queue-vs-pubsub-push-pull, kafka-topic-partition-offset]
---

## Trả lời ngắn

Kafka là distributed log: message được ghi bền, giữ theo retention, consumer tự quản offset và có thể đọc lại. RabbitMQ là message queue thông minh: broker định tuyến qua exchange, đẩy message cho consumer và xoá sau khi ack. Kafka thắng ở throughput, replay, nhiều consumer độc lập và stream processing; RabbitMQ thắng ở routing linh hoạt, ưu tiên, delay, ack từng message và độ trễ thấp ở lưu lượng vừa.

## Giải thích sâu

| Tiêu chí | Kafka | RabbitMQ |
|---|---|---|
| Mô hình | Log, pull, consumer giữ offset | Queue, push, broker giữ trạng thái |
| Sau khi đọc | Vẫn còn, replay được | Bị xoá sau ack |
| Thứ tự | Theo partition | Theo queue (một consumer) |
| Scale | Partition trên nhiều broker, hàng triệu msg/s | Quorum queue, thường hàng chục nghìn msg/s/queue |
| Routing | Theo topic/key | Exchange direct/topic/fanout/headers |
| Retry/DLQ | Tự làm (retry topic) | Có sẵn dead-letter exchange, TTL |

### Chọn theo thứ tự nào

1. Ngữ nghĩa cần có: cần replay, event sourcing, nhiều team cùng đọc một luồng? Kafka. Cần task queue với routing, priority, từng message ack/requeue? RabbitMQ.
2. Yêu cầu độ bền và thứ tự.
3. Quy mô throughput và retention.
4. Năng lực vận hành của đội và dịch vụ managed sẵn có (MSK, Confluent Cloud, Amazon MQ, SQS/SNS).
5. Hệ sinh thái: Kafka Connect, Streams, Debezium.

Với hệ thống xử lý đơn hàng: Kafka hợp làm xương sống sự kiện (`OrderPlaced` cho nhiều service, audit, replay), còn các tác vụ lệnh từng việc (gửi email, tạo PDF) có thể dùng RabbitMQ hoặc SQS. Nếu lưu lượng thấp và một team, bảng job trong DB với `SKIP LOCKED` có khi là đủ.

## Mẹo trả lời / Câu hỏi nối tiếp

- Đừng trả lời "Kafka nhanh hơn"; nêu khác biệt mô hình rồi gắn với yêu cầu.
- Hỏi tiếp: Redis Streams, Pulsar, SQS ở đâu? Pulsar tách compute/storage; SQS không cần vận hành nhưng thứ tự chỉ có ở FIFO queue.
- Ý Senior: nói về chi phí đổi broker sau này (client, semantics, monitoring) để biện minh lựa chọn.
- **Hiểu lầm thường gặp:** RabbitMQ không bền. Quorum queue với publisher confirm vẫn bền; khác biệt là mô hình, không phải độ tin cậy.
