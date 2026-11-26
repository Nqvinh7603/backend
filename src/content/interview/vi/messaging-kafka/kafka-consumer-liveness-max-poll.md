---
title: "Heartbeat, session.timeout.ms và max.poll.interval.ms khác nhau thế nào, và xử lý record mất nhiều phút ra sao?"
level: mid
access: pro
order: 130
tags: [kafka, consumer, liveness]
posts: [kafka-consumer-group-rebalance-va-liveness, cau-hinh-kafka-theo-muc-tieu, kafka-so-partition-lag-va-tac-vu-dai]
related: [kafka-consumer-group-basics, kafka-rebalance-protocols, kafka-offset-commit-strategies]
---

## Trả lời ngắn

Kafka kiểm tra hai thứ khác nhau. Heartbeat do thread nền gửi, chứng minh process còn sống; mất heartbeat quá `session.timeout.ms` (mặc định 45 giây) thì bị loại. `max.poll.interval.ms` (mặc định 5 phút) chứng minh vòng xử lý còn tiến triển: nếu hai lần `poll()` cách nhau quá ngưỡng, consumer tự rời group dù heartbeat vẫn đều. Xử lý một batch 6 phút sẽ gây rebalance, commit thất bại và xử lý lặp vô tận.

## Giải thích sâu

### Triệu chứng kinh điển

Consumer không lỗi, heartbeat đều, nhưng lag không giảm và side effect bị lặp (email gửi nhiều lần). Nguyên nhân: batch `max.poll.records=500` × 1 giây/record = 8 phút > 5 phút. Consumer bị đẩy khỏi group, commit báo `CommitFailedException`, partition giao cho consumer khác, nó đọc lại từ offset cũ và cũng quá hạn. Vòng lặp không bao giờ tiến.

### Cách sửa theo mức độ

1. Giảm `max.poll.records` (ví dụ 50) để mỗi vòng ngắn lại; đây là cách đầu tiên.
2. Tăng `max.poll.interval.ms` cho vừa thời gian xử lý tệ nhất cộng biên an toàn.
3. Làm xử lý nhanh hơn: gọi I/O song song trong batch, timeout cho lời gọi ngoài.
4. Việc kéo dài 6–10 phút mỗi record: đừng giữ trong vòng poll. Dùng `pause()` partition, xử lý ở worker thread, vẫn gọi `poll()` (trả về rỗng) để giữ liveness, xong thì `resume()` và commit. Hoặc tách hẳn: consumer chỉ ghi job vào bảng/hàng đợi công việc có trạng thái, worker riêng xử lý và báo kết quả qua topic khác.

```java
consumer.pause(consumer.assignment());
future = executor.submit(() -> process(record));
while (!future.isDone()) consumer.poll(Duration.ofMillis(100)); // giữ liveness
consumer.resume(consumer.assignment());
```

### Cấu hình liên quan

`heartbeat.interval.ms` nên khoảng một phần ba `session.timeout.ms`. Session timeout nhỏ phát hiện chết nhanh nhưng dễ bị loại oan khi GC pause.

## Mẹo trả lời / Câu hỏi nối tiếp

- Luôn xem log có "leaving group" hay "poll timeout expired" khi lag tăng mà không có lỗi.
- Ý Senior: side effect phải idempotent vì kịch bản này chắc chắn tạo xử lý lặp.
- **Hiểu lầm thường gặp:** heartbeat đều là consumer khoẻ. Heartbeat chạy ở thread riêng, không chứng minh vòng xử lý đang chạy.
