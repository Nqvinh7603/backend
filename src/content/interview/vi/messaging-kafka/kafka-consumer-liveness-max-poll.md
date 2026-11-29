---
title: "Heartbeat, session.timeout.ms và max.poll.interval.ms khác nhau thế nào, và xử lý record mất nhiều phút ra sao?"
level: mid
access: pro
order: 420
subtopic: consumer
tags: [kafka, consumer, liveness]
posts: [kafka-consumer-group-rebalance-va-liveness, cau-hinh-kafka-theo-muc-tieu, kafka-so-partition-lag-va-tac-vu-dai]
related: [kafka-consumer-group-basics, kafka-rebalance-protocols, kafka-offset-commit-strategies]
---

## Trả lời ngắn

Kafka kiểm **hai thứ khác nhau**. **Heartbeat** do thread nền gửi, chứng minh **process còn sống**; mất heartbeat quá `session.timeout.ms` (mặc định 45 giây) thì bị loại. **`max.poll.interval.ms`** (mặc định 5 phút) chứng minh **vòng xử lý còn tiến triển**: hai lần `poll()` cách nhau quá ngưỡng thì consumer tự rời group, **dù heartbeat vẫn đều**. Một batch xử lý 6 phút sẽ gây rebalance, commit thất bại và xử lý lặp vô tận.

## 1. Triệu chứng kinh điển là gì?

Consumer không lỗi, heartbeat đều, nhưng **lag không giảm** và side effect **bị lặp** (email gửi nhiều lần).

```text
max.poll.records = 500 × 1 giây/record = 8 phút > 5 phút
→ bị đẩy khỏi group → CommitFailedException
→ partition sang consumer khác → đọc lại từ offset cũ → cũng quá hạn → lặp mãi
```

## 2. Sửa theo mức độ thế nào?

1. **Giảm `max.poll.records`** (ví dụ 50) cho mỗi vòng ngắn lại: cách đầu tiên.
2. **Tăng `max.poll.interval.ms`** vừa thời gian xử lý tệ nhất cộng biên.
3. **Xử lý nhanh hơn**: I/O song song trong batch, timeout cho lời gọi ngoài.
4. **Mỗi record 6–10 phút**: đừng giữ trong vòng poll (xem mục 3).

## 3. Việc rất dài thì làm sao?

**`pause()`** partition, xử lý ở worker thread, vẫn gọi `poll()` (trả rỗng) để giữ liveness, xong thì **`resume()`** và commit:

```java
consumer.pause(consumer.assignment());
future = executor.submit(() -> process(record));
while (!future.isDone()) consumer.poll(Duration.ofMillis(100));   // giữ liveness
consumer.resume(consumer.assignment());
```

Hoặc tách hẳn: consumer chỉ ghi job vào **bảng/hàng đợi công việc có trạng thái**, worker riêng xử lý và báo kết quả qua topic khác.

## Tóm tắt

- Heartbeat = process sống; `max.poll.interval.ms` = vòng xử lý tiến triển.
- Batch quá lâu: bị loại, commit lỗi, xử lý lặp.
- Giảm `max.poll.records` trước tiên.
- Việc dài: `pause()`/`resume()` hoặc tách ra hàng đợi công việc.
- Side effect phải idempotent.

## Câu hỏi nối tiếp

- **Log nào cần tìm?** "leaving group" hoặc "poll timeout expired" khi lag tăng mà không có lỗi.
- **Đặt heartbeat thế nào?** `heartbeat.interval.ms` khoảng một phần ba `session.timeout.ms`. Session timeout nhỏ phát hiện chết nhanh nhưng dễ bị loại oan khi GC pause.
- **Bẫy:** "Heartbeat đều là consumer khoẻ." Heartbeat chạy ở thread riêng, không chứng minh vòng xử lý đang chạy.

::::deep[Với giao thức consumer mới (KIP-848)]
Từ Kafka 4.0, giao thức consumer group mới (`group.protocol=consumer`) chuyển phần lớn điều phối sang broker: session timeout và heartbeat interval do broker cấu hình (`group.consumer.session.timeout.ms`, `group.consumer.heartbeat.interval.ms`), client không đặt `session.timeout.ms`/`heartbeat.interval.ms` nữa. `max.poll.interval.ms` vẫn là cấu hình phía client và vẫn quyết định consumer có bị coi là treo hay không.
::::
