---
title: "Một record luôn làm consumer ném exception: chuyện gì xảy ra, và thiết kế retry/DLQ thế nào mà vẫn giữ thứ tự?"
level: mid
access: pro
order: 530
subtopic: reliable-processing
tags: [kafka, retry, dlq, poison-pill]
posts: [kafka-so-partition-lag-va-tac-vu-dai, kafka-consumer-group-rebalance-va-liveness, rabbitmq-ack-prefetch-dlx-retry, spring-kafka-spring-amqp-thuc-chien]
related: [kafka-ordering-guarantees, idempotent-kafka-consumer, kafka-consumer-lag-scaling]
quiz:
  question: "Một record JSON hỏng luôn làm consumer lỗi deserialize, và handler retry nó vô hạn. Hệ quả và cách xử lý đúng là gì?"
  options:
    - "Broker tự xoá record lỗi khỏi partition sau vài lần"
    - "Chỉ record đó chậm, các record sau vẫn chạy song song"
    - "Partition kẹt, lag tăng; lỗi vĩnh viễn thì đẩy sang DLT rồi đi tiếp"
    - "Tăng số lần retry để chắc chắn record cuối cùng sẽ qua"
  answer: 2
  why: "Consumer đọc tuần tự trong partition, nên một poison pill chặn mọi record sau nó. Lỗi vĩnh viễn retry bao nhiêu cũng không qua: đưa sang dead letter topic kèm header lỗi, lỗi deserialize dùng `ErrorHandlingDeserializer`."
  wrong:
    - "Broker không biết consumer lỗi gì và không xoá record theo số lần đọc. Record chỉ mất theo retention."
    - "Consumer đọc tuần tự trong partition. Offset không qua được record lỗi thì mọi record phía sau cũng đứng chờ."
    - "JSON hỏng thì thử bao nhiêu lần cũng hỏng. Retry chỉ có ích với lỗi tạm thời."
---

## Trả lời ngắn

Record luôn lỗi gọi là poison pill, retry mãi thì kẹt cả partition. Lỗi tạm thì retry có giới hạn, lỗi vĩnh viễn thì sang dead letter topic (DLT) rồi đọc tiếp.

```mermaid
flowchart TB
  subgraph T["Topic orders"]
    P0["P0: 40, 41 lỗi, 42"]
  end
  P0 --> C["Group billing"]
  C -->|"lỗi tạm: retry backoff"| R["orders-retry"]
  R -->|"hết lượt"| D
  C -->|"lỗi vĩnh viễn"| D["orders-dlt kèm header lỗi"]
  C -.->|"commit 42, đi tiếp"| P0
```

**3 ý phải nói:**

1. Poison pill chặn cả partition.
2. Lỗi vĩnh viễn thì sang DLT.
3. Cần thứ tự thì cùng key phải chờ.

## 1. Poison pill chặn các record phía sau

Log lặp đi lặp lại một lỗi parse JSON ở offset 41. Consumer đọc tuần tự, chưa qua được 41 thì chưa tới 42, nên mọi đơn phía sau đứng chờ.

JSON đã hỏng thì thử lần thứ một trăm vẫn hỏng. DB đang khởi động lại thì khác, vài giây sau thử lại là được. Code phải tách hai loại này.

## 2. Retry và DLT trong Spring Kafka

```java
var recoverer = new DeadLetterPublishingRecoverer(template);   // gửi sang <topic>-dlt
var handler = new DefaultErrorHandler(recoverer, new FixedBackOff(1000L, 3));
handler.addNotRetryableExceptions(ValidationException.class);  // lỗi vĩnh viễn: sang DLT ngay
```

Lỗi tạm được thử lại 3 lần, cách nhau 1 giây, rồi mới sang DLT. Trong lúc đó partition vẫn đứng chờ. Không muốn chờ thì chuyển record sang retry topic như trong hình.

JSON hỏng gây lỗi trước khi listener được gọi. Bọc deserializer bằng `ErrorHandlingDeserializer` thì handler ở trên mới bắt được.

## 3. Giữ thứ tự theo key với DLT

`Paid` của đơn 7 vào DLT, cần thứ tự thì `Shipped` phải chờ. Ghi `order-7` vào bảng key đang tạm dừng, record sau cùng key gặp bảng này thì cất lại chờ. Sửa xong `Paid`, phát lại các event của đơn 7 theo thứ tự cũ rồi gỡ key. Đơn khác vẫn chạy.

## Câu hỏi nối tiếp

- **DLT cần gì để không bị bỏ quên?** Người phụ trách, cảnh báo, công cụ phát lại, và header ghi lỗi, offset gốc, số lần thử.
- **Retry tại chỗ hay qua retry topic?** Tại chỗ giữ thứ tự nhưng kẹt partition; retry topic không kẹt nhưng đảo thứ tự.
- **Bẫy:** Đẩy vào DLQ rồi coi như xong. Bỏ qua một event có thể làm sai mọi event sau của cùng key, như giao hàng cho đơn chưa ghi nhận thanh toán.
