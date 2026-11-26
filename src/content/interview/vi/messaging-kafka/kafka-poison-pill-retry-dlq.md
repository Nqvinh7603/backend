---
title: "Một record luôn làm consumer ném exception: chuyện gì xảy ra, và thiết kế retry/DLQ thế nào mà vẫn giữ thứ tự?"
level: mid
access: pro
order: 160
tags: [kafka, retry, dlq, poison-pill]
posts: [kafka-so-partition-lag-va-tac-vu-dai, kafka-consumer-group-rebalance-va-liveness]
related: [kafka-ordering-guarantees, idempotent-kafka-consumer, kafka-consumer-lag-scaling]
---

## Trả lời ngắn

Nếu consumer cứ retry hoặc không commit qua record đó, partition bị kẹt vĩnh viễn ("poison pill"): lag tăng, các record sau không được xử lý. Phải phân loại lỗi: lỗi tạm thời (timeout, DB bận) thì retry có backoff và giới hạn; lỗi vĩnh viễn (deserialize hỏng, dữ liệu sai) thì đẩy sang dead letter topic kèm thông tin lỗi rồi đi tiếp. Muốn giữ thứ tự theo key thì khi một key bị đẩy vào DLQ, các record sau của cùng key cũng phải chờ hoặc đi theo.

## Giải thích sâu

### Spring Kafka

```java
@Bean
DefaultErrorHandler errorHandler(KafkaTemplate<Object, Object> t) {
    var recoverer = new DeadLetterPublishingRecoverer(t);  // -> orders.DLT
    var h = new DefaultErrorHandler(recoverer, new ExponentialBackOff(500, 2));
    h.addNotRetryableExceptions(ValidationException.class);
    return h;
}
```

Lỗi deserialize xảy ra trước khi tới listener; bọc bằng `ErrorHandlingDeserializer` để nó cũng vào DLT thay vì làm consumer chết lặp lại.

### Retry chặn và retry không chặn

| | Retry tại chỗ (blocking) | Retry topic (non-blocking) |
|---|---|---|
| Thứ tự | Giữ | Vỡ: record sau đi trước |
| Lag khi downstream chết | Partition đứng | Partition chính vẫn chạy |
| Hợp với | Event cần thứ tự (trạng thái đơn) | Event độc lập (gửi email) |

`@RetryableTopic` tạo chuỗi `orders-retry-0`, `orders-retry-1`, `orders-dlt` với độ trễ tăng dần.

### Giữ thứ tự theo key khi có poison pill

Khi record của key K vào DLQ, ghi K vào một "parking set" (bảng DB hoặc state store). Các record sau của K cũng được chuyển thẳng vào hàng chờ đó thay vì xử lý, để không áp dụng event mới trên trạng thái thiếu. Sau khi sửa lỗi, replay theo đúng thứ tự rồi bỏ K khỏi parking set. Các key khác không bị ảnh hưởng.

## Mẹo trả lời / Câu hỏi nối tiếp

- DLQ phải có người sở hữu: alert, dashboard, công cụ replay; DLQ không ai xem là chỗ mất dữ liệu.
- Lưu header lỗi (exception, offset gốc, số lần thử) cùng message trong DLQ.
- Ý Senior: retry vô hạn trên lỗi vĩnh viễn là lỗi thiết kế phổ biến nhất ở consumer.
- **Hiểu lầm thường gặp:** cứ đưa vào DLQ là xong. Nếu nghiệp vụ cần thứ tự, bỏ qua một event có thể làm sai mọi event sau của cùng key.
