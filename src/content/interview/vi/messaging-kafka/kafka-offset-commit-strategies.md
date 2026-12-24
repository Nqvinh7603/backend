---
title: "Commit offset trong Kafka thế nào cho đúng: auto-commit có an toàn không, auto.offset.reset dùng khi nào?"
level: mid
access: pro
order: 410
subtopic: consumer
tags: [kafka, consumer, offset-commit]
posts: [cau-hinh-kafka-theo-muc-tieu, kafka-consumer-group-rebalance-va-liveness]
related: [messaging-delivery-semantics, idempotent-kafka-consumer, kafka-consumer-liveness-max-poll]
quiz:
  question: "Consumer bật `enable.auto.commit=true`, `poll()` rồi đẩy record sang thread pool xử lý. Service crash ngay sau một lần auto-commit. Rủi ro là gì?"
  options:
    - "Record bị xử lý lặp, vì auto-commit chỉ chạy sau khi xử lý xong"
    - "Không rủi ro gì, auto-commit chờ thread pool xong mới commit"
    - "Consumer đọc lại từ đầu topic theo `auto.offset.reset`"
    - "Record đã được commit nhưng chưa xử lý xong sẽ bị mất"
  answer: 3
  why: "Auto-commit commit những gì `poll()` đã trả về, không biết xử lý xong chưa, nên record còn trong thread pool bị mất. `auto.offset.reset` chỉ dùng khi group chưa có offset."
  wrong:
    - "Auto-commit chạy theo chu kỳ trong `poll()`, không đợi xử lý xong. Ở đây offset đã commit nên record không được giao lại."
    - "Auto-commit không biết gì về thread pool. Nó commit những gì `poll()` đã trả về."
    - "`auto.offset.reset` chỉ dùng khi group chưa có offset hợp lệ. Ở đây đã có offset commit nên consumer đọc tiếp từ đó."
---

## Trả lời ngắn

**Auto-commit** commit định kỳ, **không biết đã xử lý xong chưa**, nên có thể mất hoặc lặp. Dữ liệu quan trọng: **tắt auto-commit, xử lý xong mới commit**.

```mermaid
flowchart TD
  P["poll"] --> X["Xử lý xong batch"]
  X --> C["commitAsync"]
  C --> P
  R["Rebalance hoặc đóng"] --> S["commitSync phần đã xong"]
```

**3 ý phải nói:**

1. Auto-commit không biết xử lý xong chưa.
2. Commit thủ công sau khi xử lý.
3. `auto.offset.reset` chỉ dùng khi chưa có offset.

## 1. Auto-commit nguy hiểm khi nào?

Giống đánh dấu "đã giao" ngay khi đưa hàng lên xe, chưa biết khách nhận chưa: xe hỏng giữa đường là hàng mất mà sổ vẫn ghi đã giao.

- Đẩy record sang **thread pool** xử lý rồi auto-commit chạy: crash lúc đó thì record **chưa xử lý mà đã commit**, bị mất.
- Xử lý xong nhưng crash trước lần commit kế: record bị **xử lý lại**.

Auto-commit chỉ ổn khi xử lý đồng bộ trong vòng `poll()` và chấp nhận lặp.

## 2. Commit thủ công viết thế nào?

```java
while (running) {
    var records = consumer.poll(Duration.ofMillis(500));
    process(records);          // xong hết mới commit
    consumer.commitAsync();
}
// khi đóng hoặc bị thu partition: commitSync() phần đã xử lý
```

Không commit trong `onPartitionsLost`: partition đã thuộc consumer khác.

## 3. `auto.offset.reset` chọn gì?

Chỉ dùng khi group **chưa có offset** (hoặc offset đã hết retention): `earliest` đọc từ đầu, `latest` chỉ đọc message mới.

## Câu hỏi nối tiếp

- **Có nên commit từng record?** Tốn request; commit theo batch hoặc theo thời gian.
- **Exactly-once với DB?** Lưu offset trong cùng transaction DB với kết quả, khởi động thì `seek()` tới đó.
- **Bẫy:** "`earliest` làm consumer đọc lại từ đầu mỗi lần restart." Nó chỉ có tác dụng khi chưa có offset đã commit.
