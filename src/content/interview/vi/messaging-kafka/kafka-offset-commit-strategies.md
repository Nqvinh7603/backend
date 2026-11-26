---
title: "Commit offset trong Kafka thế nào cho đúng: auto-commit có an toàn không, auto.offset.reset dùng khi nào?"
level: mid
access: pro
order: 120
tags: [kafka, consumer, offset-commit]
posts: [cau-hinh-kafka-theo-muc-tieu, kafka-consumer-group-rebalance-va-liveness]
related: [messaging-delivery-semantics, idempotent-kafka-consumer, kafka-consumer-liveness-max-poll]
---

## Trả lời ngắn

`enable.auto.commit=true` commit định kỳ (mặc định 5 giây) offset của những gì `poll()` đã trả về, không quan tâm bạn đã xử lý xong hay chưa. Nếu xử lý bất đồng bộ hoặc ở thread khác, crash có thể làm mất message; nếu crash trước lần commit, message bị xử lý lại. Với dữ liệu quan trọng, tắt auto-commit và commit thủ công sau khi xử lý xong. `auto.offset.reset` chỉ áp dụng khi group chưa có offset hoặc offset đã hết retention: `earliest` đọc từ đầu, `latest` chỉ đọc message mới.

## Giải thích sâu

```java
props.put("enable.auto.commit", "false");
while (running) {
    var records = consumer.poll(Duration.ofMillis(500));
    for (var r : records) handle(r);          // idempotent
    if (!records.isEmpty()) consumer.commitAsync();
}
// khi tắt: consumer.commitSync() trong finally
```

- `commitAsync` nhanh nhưng không retry (tránh commit offset cũ đè offset mới); `commitSync` lúc đóng hoặc khi rebalance để chắc chắn.
- Offset commit là "offset tiếp theo cần đọc", tức `lastProcessed + 1`. Spring Kafka xử lý việc này với `AckMode.BATCH` hoặc `MANUAL`.
- Auto-commit thực ra an toàn ở mức at-least-once nếu xử lý đồng bộ trong vòng lặp poll, vì commit xảy ra trong lần `poll()` kế tiếp. Rủi ro mất dữ liệu đến khi bạn đẩy record sang thread pool rồi poll tiếp.

### Commit khi rebalance

Trong `onPartitionsRevoked` (partition bị lấy lại có trật tự), hãy commit offset đã xử lý. Trong `onPartitionsLost` (consumer bị coi là chết, partition có thể đã giao cho người khác) không được commit: commit sẽ thất bại hoặc ghi đè tiến độ của consumer mới. Chỉ dọn tài nguyên.

### `auto.offset.reset`

Service mới cần xử lý lịch sử thì `earliest`; consumer chỉ quan tâm hiện tại (notification realtime) thì `latest`. `none` ném lỗi, hợp khi muốn con người quyết định. Lưu ý: group mới với `latest` sẽ bỏ qua mọi message gửi trước khi nó join lần đầu.

## Mẹo trả lời / Câu hỏi nối tiếp

- Ý Senior: lưu offset trong cùng transaction DB với kết quả xử lý (`seek()` khi khởi động) để có exactly-once với DB.
- Hỏi tiếp: commit từng record có nên không? Tốn request; commit theo batch hoặc theo thời gian.
- **Hiểu lầm thường gặp:** `auto.offset.reset=earliest` làm consumer đọc lại từ đầu mỗi lần restart. Nó chỉ có tác dụng khi chưa có offset đã commit.
