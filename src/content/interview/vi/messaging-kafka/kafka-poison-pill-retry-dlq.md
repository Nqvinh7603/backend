---
title: "Một record luôn làm consumer ném exception: chuyện gì xảy ra, và thiết kế retry/DLQ thế nào mà vẫn giữ thứ tự?"
level: mid
access: pro
order: 530
subtopic: reliable-processing
tags: [kafka, retry, dlq, poison-pill]
posts: [kafka-so-partition-lag-va-tac-vu-dai, kafka-consumer-group-rebalance-va-liveness]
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
---

## Trả lời ngắn

Một record luôn lỗi mà consumer cứ retry hoặc không commit qua thì **partition kẹt vĩnh viễn** (**poison pill**). Phải **phân loại lỗi**: tạm thời thì **retry có backoff, có giới hạn**; vĩnh viễn thì đẩy sang **dead letter topic** rồi đi tiếp.

```mermaid
flowchart TD
  R["Record ném exception"] --> E{"Lỗi tạm thời?"}
  E -->|"Có"| B["Retry có backoff, giới hạn"]
  B -->|"hết lượt"| D["Dead letter topic + header lỗi"]
  E -->|"Không"| D
  D --> N["Commit, đi record tiếp"]
```

**3 ý phải nói:**

1. Poison pill làm **partition kẹt**: lag tăng, record sau không được xử lý.
2. Tạm thời: **retry backoff có giới hạn**; vĩnh viễn: **DLT kèm header lỗi**; lỗi deserialize dùng **`ErrorHandlingDeserializer`**.
3. Cần thứ tự theo key: record sau **cùng key cũng phải chờ** (**parking set theo key**), rồi **replay đúng thứ tự**.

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

## Câu hỏi nối tiếp

- **DLQ cần gì để không thành nơi mất dữ liệu?** Người sở hữu, alert, dashboard, công cụ replay; lưu header lỗi (exception, offset gốc, số lần thử).
- **Lỗi thiết kế phổ biến nhất ở consumer?** Retry vô hạn trên lỗi vĩnh viễn.
- **Bẫy:** "Cứ đưa vào DLQ là xong." Nghiệp vụ cần thứ tự thì bỏ qua một event có thể làm sai mọi event sau của cùng key.
