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

Heartbeat cho biết process còn sống, mất quá `session.timeout.ms` thì consumer bị loại. `max.poll.interval.ms` (mặc định 5 phút) giới hạn khoảng cách giữa hai lần `poll()`; quá hạn thì consumer tự rời group.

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

## 1. Batch 8 phút vượt `max.poll.interval.ms`

500 record, mỗi record gọi một API mất gần một giây, vậy cả batch mất khoảng 8 phút. Thread heartbeat chạy riêng nên vẫn báo đều. Tới phút thứ 5 chưa thấy `poll()` tiếp, consumer rời group và partition được giao cho consumer khác.

Ba phút sau batch cũ xử lý xong nhưng commit bị lỗi, vì partition đã đổi chủ. Consumer mới đọc lại đúng batch đó và cũng quá hạn. Log có "leaving group" hoặc "poll timeout has expired", còn lag cứ tăng.

## 2. Giảm `max.poll.records` trước khi tăng timeout

Cũng tốc độ đó, `max.poll.records=100` cho batch khoảng 1,6 phút, nằm gọn trong hạn. Sau đó mới tối ưu phần xử lý, như gom nhiều lệnh ghi DB hay bớt gọi mạng.

Chỉ tăng `max.poll.interval.ms` khi batch dài là hợp lý. Đổi lại, consumer bị treo thật cũng lâu bị phát hiện hơn.

## 3. Record chạy nhiều phút cần `pause()` hoặc hàng đợi riêng

Bạn có thể `pause()` partition, xử lý ở thread khác và vẫn gọi `poll()` đều. Việc xong thì commit rồi `resume()`. Nếu việc kéo dài hàng chục phút, nên chuyển nó sang hàng đợi công việc riêng.

Cả hai cách vẫn có thể xử lý lại một record, nên thao tác ghi phải idempotent.

## Câu hỏi nối tiếp

- **Khi nào consumer bị loại vì heartbeat?** Khi mất heartbeat quá `session.timeout.ms` (45 giây), thường do process chết hoặc GC pause dài.
- **Đặt `heartbeat.interval.ms` thế nào?** Khoảng một phần ba `session.timeout.ms`.
- **Bẫy:** Chỉ nhìn heartbeat để kết luận consumer khoẻ là sai. Vòng xử lý có thể treo hẳn mà thread heartbeat vẫn gửi đều.
