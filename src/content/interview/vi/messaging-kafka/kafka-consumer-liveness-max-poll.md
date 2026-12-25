---
title: "Heartbeat, session.timeout.ms và max.poll.interval.ms khác nhau thế nào, và xử lý record mất nhiều phút ra sao?"
level: mid
access: pro
order: 430
subtopic: consumer
tier: extended
tags: [kafka, consumer, liveness]
posts: [kafka-consumer-group-rebalance-va-liveness, cau-hinh-kafka-theo-muc-tieu, kafka-so-partition-lag-va-tac-vu-dai]
related: [kafka-consumer-group-basics, kafka-rebalance-protocols, kafka-offset-commit-strategies]
quiz:
  question: "Mỗi `poll()` trả 500 record, xử lý hết mất 8 phút; `max.poll.interval.ms` để mặc định 5 phút, heartbeat vẫn đều. Chuyện gì xảy ra?"
  options:
    - "Không sao, heartbeat còn đều nên consumer vẫn trong group"
    - "Broker tự gia hạn vì thấy consumer vẫn còn sống"
    - "Consumer bị loại sau `session.timeout.ms` 45 giây"
    - "Consumer rời group, commit lỗi và batch bị xử lý lại"
  answer: 3
  why: "Heartbeat chỉ chứng minh process còn sống; quá `max.poll.interval.ms` giữa hai lần `poll()` thì consumer tự rời group dù heartbeat đều. Sửa trước tiên bằng giảm `max.poll.records`."
  wrong:
    - "Heartbeat chỉ cho biết process còn sống. Vòng `poll()` có hạn riêng là `max.poll.interval.ms`, và 8 phút đã vượt 5 phút."
    - "Không có cơ chế tự gia hạn. `max.poll.interval.ms` là ngưỡng cố định, muốn dài hơn phải tự cấu hình."
    - "`session.timeout.ms` chỉ tính khi heartbeat ngừng. Ở đây heartbeat vẫn đều, thứ bị vượt là `max.poll.interval.ms`."
---

## Trả lời ngắn

Kafka kiểm **hai thứ khác nhau**: **heartbeat** chứng minh process còn sống; **`max.poll.interval.ms`** (mặc định 5 phút) chứng minh vòng xử lý còn chạy. Hai lần `poll()` cách quá ngưỡng thì consumer **tự rời group**.

```mermaid
flowchart TD
  P["poll trả 500 record"] --> X["Xử lý mất 8 phút"]
  X --> O{"Quá max.poll.interval.ms?"}
  O -->|"có"| L["Rời group, commit lỗi"]
  L --> R["Batch bị xử lý lại"]
  O -->|"không"| C["Commit, poll tiếp"]
```

**3 ý phải nói:**

1. Heartbeat đều không đủ.
2. Giảm `max.poll.records` trước.
3. Việc dài: tách ra, idempotent.

## 1. Triệu chứng là gì?

Giống ca trực: bảo vệ thấy bạn còn ngồi đó (heartbeat), nhưng quản lý thấy 8 phút chưa xong việc nào thì giao việc cho người khác.

- Lag tăng mà không có lỗi rõ ràng.
- Log có "leaving group" hoặc "poll timeout expired".
- Commit lỗi, cùng batch bị xử lý **lặp đi lặp lại**.

## 2. Sửa theo thứ tự nào?

1. **Giảm `max.poll.records`** để mỗi batch xong nhanh.
2. Làm việc xử lý nhanh hơn: gom ghi DB, bớt gọi mạng.
3. Tăng `max.poll.interval.ms` nếu batch dài là hợp lý.

## 3. Việc rất dài thì làm sao?

- `pause()` partition, xử lý ở thread khác, vẫn gọi `poll()` đều, xong thì `resume()`.
- Hoặc chuyển việc sang hàng đợi công việc riêng.
- Side effect phải **idempotent** vì vẫn có thể bị xử lý lại.

## Câu hỏi nối tiếp

- **Heartbeat bị loại khi nào?** Mất heartbeat quá `session.timeout.ms` (45 giây): process chết, GC pause dài.
- **Đặt `heartbeat.interval.ms` thế nào?** Khoảng một phần ba `session.timeout.ms`.
- **Bẫy:** "Heartbeat đều là consumer khoẻ." Heartbeat chạy ở thread riêng, không chứng minh vòng xử lý đang chạy.
