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

Kafka coi record là **xong khi listener trả về**. Đẩy sang thread pool rồi trả về thì offset **commit trước khi việc chạy**; pod chết là việc trong pool **mất hẳn**.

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

## 1. Tăng tốc đúng cách

Giống thủ kho ký "đã nhận" khi hàng mới để ngoài cửa: hàng bị mất thì giấy vẫn ghi đã nhận.

- **Song song theo partition**: `concurrency = 6` cho topic 6 partition, mỗi thread một partition, vẫn giữ thứ tự theo key.
- **Xử lý theo batch**: nhận lô, ghi DB một lần, rồi mới commit.
- Thật cần pool riêng: chỉ commit offset tới record **liên tục đã xong** (thư viện như Confluent Parallel Consumer làm việc này).

```java
@KafkaListener(topics = "orders", concurrency = "6")
public void on(OrderEvent e) {
    orderService.handle(e);   // xong mới trả về, commit theo AckMode.RECORD/BATCH
}
```

## 2. Duyệt code consumer AI viết

- Có `submit`, `CompletableFuture.runAsync` hay `@Async` trong listener: hỏi offset commit lúc nào.
- `enable.auto.commit=true` cộng xử lý bất đồng bộ: gần như chắc mất message.
- Kiểm thử: kill pod giữa lúc đang xử lý, đếm lại số đơn.

## Câu hỏi nối tiếp

- **Chọn cách commit offset?** Xem [Các cách commit offset](https://steelreed.com/interview/messaging-kafka/kafka-offset-commit-strategies/).
- **Xử lý chậm làm consumer bị đá khỏi group?** Giảm `max.poll.records` hoặc tách việc nặng ra hàng đợi riêng có lưu bền.
- **Bẫy:** "Lag giảm là nhanh hơn." Lag giảm vì offset được commit sớm, không phải vì việc đã xong.
