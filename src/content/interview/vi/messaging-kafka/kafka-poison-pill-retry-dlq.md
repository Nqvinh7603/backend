---
title: "Một record luôn làm consumer ném exception: chuyện gì xảy ra, và thiết kế retry/DLQ thế nào mà vẫn giữ thứ tự?"
level: mid
access: pro
order: 510
subtopic: reliable-processing
tags: [kafka, retry, dlq, poison-pill]
posts: [kafka-so-partition-lag-va-tac-vu-dai, kafka-consumer-group-rebalance-va-liveness]
related: [kafka-ordering-guarantees, idempotent-kafka-consumer, kafka-consumer-lag-scaling]
---

## Trả lời ngắn

Consumer cứ retry hoặc không commit qua một record lỗi thì **partition kẹt vĩnh viễn** (**poison pill**, "viên thuốc độc"): lag tăng, record sau không được xử lý. Phải **phân loại lỗi**: lỗi **tạm thời** (timeout, DB bận) thì retry có backoff và giới hạn; lỗi **vĩnh viễn** (deserialize hỏng, dữ liệu sai) thì đẩy sang **dead letter topic** kèm thông tin lỗi rồi đi tiếp. Cần **giữ thứ tự theo key** thì record sau của cùng key cũng phải chờ.

## 1. Cấu hình trong Spring Kafka thế nào?

```java
@Bean
DefaultErrorHandler errorHandler(KafkaTemplate<Object, Object> t) {
    var recoverer = new DeadLetterPublishingRecoverer(t);          // -> orders.DLT
    var h = new DefaultErrorHandler(recoverer, new ExponentialBackOff(500, 2));
    h.addNotRetryableExceptions(ValidationException.class);       // lỗi vĩnh viễn: không retry
    return h;
}
```

**Lỗi deserialize** xảy ra trước khi tới listener: bọc bằng `ErrorHandlingDeserializer` để nó cũng vào DLT, thay vì làm consumer chết lặp lại.

## 2. Retry chặn hay không chặn?

| Tiêu chí | Retry tại chỗ (blocking) | Retry topic (non-blocking) |
|---|---|---|
| Thứ tự | Giữ | Vỡ: record sau đi trước |
| Khi downstream chết | Partition đứng | Partition chính vẫn chạy |
| Hợp với | Event cần thứ tự (trạng thái đơn) | Event độc lập (gửi email) |

`@RetryableTopic` tạo chuỗi `orders-retry-0`, `orders-retry-1`, `orders-dlt` với độ trễ tăng dần.

## 3. Giữ thứ tự theo key khi có poison pill thế nào?

1. Record của key K vào DLQ: ghi K vào **"parking set"** (bảng DB hoặc state store).
2. Record sau của K **chuyển thẳng vào hàng chờ đó**, không xử lý, để không áp event mới lên trạng thái thiếu.
3. Sửa lỗi xong: **replay theo đúng thứ tự**, rồi bỏ K khỏi parking set.

Các key khác không bị ảnh hưởng.

## Tóm tắt

- Poison pill làm partition kẹt.
- Lỗi tạm thời: retry có backoff, có giới hạn.
- Lỗi vĩnh viễn: DLT kèm header lỗi.
- `ErrorHandlingDeserializer` cho lỗi deserialize.
- Cần thứ tự: parking set theo key, replay đúng thứ tự.

## Câu hỏi nối tiếp

- **DLQ cần gì để không thành nơi mất dữ liệu?** Người sở hữu, alert, dashboard, công cụ replay; lưu header lỗi (exception, offset gốc, số lần thử).
- **Lỗi thiết kế phổ biến nhất ở consumer?** Retry vô hạn trên lỗi vĩnh viễn.
- **Bẫy:** "Cứ đưa vào DLQ là xong." Nghiệp vụ cần thứ tự thì bỏ qua một event có thể làm sai mọi event sau của cùng key.
