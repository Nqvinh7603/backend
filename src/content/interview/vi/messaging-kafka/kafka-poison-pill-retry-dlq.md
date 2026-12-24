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

**Poison pill** là record luôn lỗi; retry mãi thì **partition kẹt**. Phân loại lỗi: **tạm thời** thì retry có giới hạn, **vĩnh viễn** thì đẩy sang **dead letter topic** (DLT) rồi đi tiếp.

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

## 1. Vì sao một record làm kẹt cả partition?

Giống băng chuyền hành lý: một vali kẹt ở cửa thì mọi vali phía sau đứng im.

Consumer đọc **tuần tự** trong partition. Record JSON hỏng retry bao nhiêu cũng không qua, nên lag tăng mãi.

## 2. Cấu hình trong Spring Kafka thế nào?

```java
var recoverer = new DeadLetterPublishingRecoverer(template);   // gửi sang <topic>-dlt
var handler = new DefaultErrorHandler(recoverer, new FixedBackOff(1000L, 3));
handler.addNotRetryableExceptions(ValidationException.class);  // lỗi vĩnh viễn: sang DLT ngay
```

Lỗi deserialize xảy ra trước code của bạn: dùng **`ErrorHandlingDeserializer`** để nó thành lỗi xử lý được.

## 3. Cần thứ tự theo key thì sao?

Bỏ qua một event có thể làm sai mọi event sau của cùng key. Record sau **cùng key** phải chờ (ghi chú key vào bảng "đang đỗ"), sửa xong thì **phát lại đúng thứ tự**.

## Câu hỏi nối tiếp

- **DLT cần gì để không thành nơi mất dữ liệu?** Người phụ trách, cảnh báo, công cụ phát lại; header lưu lỗi, offset gốc, số lần thử.
- **Retry chặn hay không chặn?** Chặn giữ thứ tự nhưng kẹt; retry topic không chặn nhưng đảo thứ tự.
- **Bẫy:** "Cứ đưa vào DLQ là xong." Nghiệp vụ cần thứ tự thì bỏ qua một event có thể làm sai mọi event sau của cùng key.
