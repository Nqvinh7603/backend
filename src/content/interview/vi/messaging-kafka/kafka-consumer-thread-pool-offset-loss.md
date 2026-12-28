---
title: "AI tăng tốc Kafka consumer bằng cách đẩy từng record sang thread pool. Lag giảm, nhưng sau một lần restart thì mất đơn. Vì sao?"
level: mid
access: pro
order: 420
subtopic: consumer
tier: extended
tags: [kafka, consumer, offset-commit, thread-pool, ai-generated-code]
posts: [ba-cau-tu-hoi-khi-review-code-ai, kafka-consumer-group-rebalance-va-liveness]
related: [kafka-offset-commit-strategies, idempotent-kafka-consumer, kafka-consumer-lag-scaling]
quiz:
  question: "Listener chỉ gọi `executor.submit(() -> process(record))` rồi trả về, offset commit sau mỗi lần poll. Pod bị kill khi pool còn 200 việc chưa xong. Sau restart?"
  options:
    - "Kafka gửi lại 200 record đó vì chúng chưa xử lý xong"
    - "Thread pool lưu việc dở xuống đĩa và chạy tiếp"
    - "Kafka tự phát hiện record chưa xử lý nhờ heartbeat"
    - "200 record bị mất: offset đã commit khi listener trả về, dù việc còn nằm trong pool"
  answer: 3
  why: "Với Kafka, “đã xử lý” nghĩa là listener đã trả về. Listener trả về ngay sau `submit`, offset được commit, việc thật còn nằm trong RAM của pool và mất khi pod chết; Kafka không gửi lại."
  wrong:
    - "Kafka chỉ nhìn offset đã commit. Offset của 200 record đó đã được commit nên Kafka coi như xong."
    - "Hàng đợi của `ExecutorService` nằm trong RAM. Pod bị kill là mất sạch."
    - "Heartbeat chỉ báo consumer còn sống, không mang thông tin record nào đã xử lý xong."
---

## Trả lời ngắn

Listener trả về là record được coi như xong. Đẩy record sang thread pool rồi trả về ngay thì offset được commit trước khi việc chạy; pod chết thì việc còn trong pool mất hẳn.

```mermaid
flowchart TD
  P["poll() lấy 500 record"] --> S["Listener: submit vào pool, trả về ngay"]
  S --> C["Commit offset 500"]
  C --> K["Pod bị kill"]
  K --> L["200 việc trong pool mất, Kafka không gửi lại"]
```

**3 ý phải nói:**

1. Commit sau khi xử lý xong.
2. Muốn nhanh: thêm partition, tăng `concurrency`.
3. Consumer phải idempotent.

## 1. Offset được commit trong khi record còn nằm trong pool

`executor.submit()` chỉ xếp việc vào hàng đợi trong RAM rồi trả về ngay. Listener vì thế chạy qua 500 record rất nhanh, Spring Kafka commit offset, và lag trên biểu đồ giảm gần về 0.

Giả sử pool mới làm xong 300 đơn thì pod bị kill. 200 đơn còn lại mất cùng RAM. Consumer khởi động lại sẽ đọc từ offset đã commit, nên Kafka không gửi lại các đơn đó.

## 2. Tăng `concurrency` để xử lý song song theo partition

Topic có 6 partition thì đặt `concurrency = 6`. Mỗi thread giữ một partition, thứ tự theo key vẫn đúng, và listener chỉ trả về khi đơn đã xử lý xong:

```java
@KafkaListener(topics = "orders", concurrency = "6")
public void on(OrderEvent e) {
    orderService.handle(e);   // xong mới trả về, commit theo AckMode.RECORD/BATCH
}
```

Nếu vẫn chậm thì nhận theo lô và ghi DB một lần trước khi commit. Dùng pool riêng thì khó hơn: record 10 và 12 xong mà 11 đang chạy thì chỉ được commit hết record 10. Confluent Parallel Consumer đã lo sẵn phần này.

## 3. Kiểm tra code consumer do AI viết

Tìm `submit`, `CompletableFuture.runAsync` và `@Async` trong listener, rồi xem offset được commit lúc nào. `enable.auto.commit=true` đi cùng xử lý bất đồng bộ cũng gây mất message. Để kiểm chứng, kill pod khi đang xử lý rồi đếm lại số đơn.

## Câu hỏi nối tiếp

- **Chọn cách commit offset thế nào?** Xem [Các cách commit offset](https://steelreed.com/interview/messaging-kafka/kafka-offset-commit-strategies/).
- **Xử lý chậm làm consumer bị loại khỏi group thì sao?** Giảm `max.poll.records` hoặc chuyển việc nặng sang hàng đợi có lưu bền.
- **Bẫy:** Thấy lag giảm mà kết luận consumer nhanh hơn là vội. Lag tính theo offset đã commit, nên commit sớm cũng làm nó giảm.
