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

Auto-commit chạy theo chu kỳ, không biết record đã xử lý xong chưa, nên có thể mất hoặc lặp. Dữ liệu quan trọng thì tắt nó, xử lý xong mới tự commit.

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

## 1. Auto-commit làm mất record trong thread pool

`poll()` trả về 500 record, code đẩy hết sang thread pool rồi quay lại `poll()` tiếp. Tới chu kỳ (mặc định 5 giây), lần `poll()` này commit luôn cả 500. Lúc đó pool mới làm xong 200 thì service crash. Khởi động lại, consumer đọc từ record 501, còn 300 record kia không ai xử lý.

Nếu xử lý xong hết rồi mới gọi `poll()` lần sau thì auto-commit không làm mất, chỉ có thể lặp khi crash trước lần commit kế. Chấp nhận lặp được thì dùng kiểu đó vẫn ổn.

## 2. Commit thủ công sau khi xử lý xong

```java
while (running) {
    var records = consumer.poll(Duration.ofMillis(500));
    process(records);          // xong hết mới commit
    consumer.commitAsync();
}
// khi đóng hoặc bị thu partition: commitSync() phần đã xử lý
```

`commitAsync()` không bắt vòng lặp đứng chờ. Một lần commit hỏng thì lần sau bù, nên chỉ lúc đóng hoặc bị thu partition mới cần `commitSync()` cho chắc. Đừng commit trong `onPartitionsLost`, vì partition có thể đã thuộc consumer khác.

## 3. `auto.offset.reset` khi group chưa có offset

Khi group chạy lần đầu và chưa có offset, Kafka mới dùng tới `auto.offset.reset`: `earliest` đọc từ record cũ nhất còn giữ, `latest` chỉ lấy record mới. Offset đã commit bị hết hạn hoặc trỏ vào record đã xoá thì cũng vậy. Bỏ sót dữ liệu là không được thì chọn `earliest`.

## Câu hỏi nối tiếp

- **Có nên commit từng record?** Thường không, tốn request. Commit theo batch hoặc theo thời gian.
- **Muốn exactly-once với DB?** Lưu offset cùng transaction với kết quả, khởi động thì `seek()` tới đó.
- **Bẫy:** Tưởng `earliest` làm consumer đọc lại từ đầu mỗi lần restart. Group đã có offset thì cấu hình này bị bỏ qua; muốn đọc lại phải reset offset.
