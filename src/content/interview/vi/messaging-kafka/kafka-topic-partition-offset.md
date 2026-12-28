---
title: "Topic, partition và offset trong Kafka là gì, và Kafka giữ message bao lâu?"
level: junior
access: pro
order: 210
subtopic: kafka-core
tags: [kafka, partition, offset, retention]
posts: [kafka-vi-sao-nhanh-va-ben]
related: [kafka-message-key-partitioning, kafka-consumer-group-basics, why-kafka-is-fast]
quiz:
  question: "Group `billing` đã đọc và commit hết topic `orders`. Group mới `analytics` subscribe topic đó với `auto.offset.reset=earliest`. Nó đọc được gì?"
  options:
    - "Không gì, vì message đã bị xoá sau khi `billing` đọc"
    - "Chỉ message đến sau khi `analytics` tham gia"
    - "Toàn bộ message còn trong retention, từ đầu"
    - "Chỉ những message `billing` chưa commit"
  answer: 2
  why: "Kafka không xoá khi đọc; mỗi group có offset riêng, nên group mới đọc lại được từ đầu những gì còn trong retention. Chỉ retention hoặc compaction mới xoá dữ liệu."
  wrong:
    - "Kafka không xoá message khi một group đọc xong. Dữ liệu chỉ mất theo retention hoặc compaction."
    - "Đó là hành vi của `latest`. Với `earliest`, group chưa có offset sẽ bắt đầu từ đầu log."
    - "Offset của `billing` chỉ thuộc về `billing`. `analytics` có offset riêng và không nhìn vào đó."
---

## Trả lời ngắn

Topic chia thành các partition. Mỗi partition là một log chỉ ghi nối đuôi, offset là vị trí record trong đó. Đọc không làm mất message; Kafka chỉ xoá theo retention hoặc compaction.

```mermaid
flowchart TB
  PR["Producer"] -->|"key order-7"| P1
  subgraph T["Topic orders"]
    P0["P0: offset 0 1 2 ... 41"]
    P1["P1: offset 0 1 2 ... 37"]
    P2["P2: offset 0 1 2 ... 55"]
  end
  P0 -->|"commit offset 41"| G1["Group billing"]
  P0 -->|"commit offset 12"| G2["Group analytics"]
```

**3 ý phải nói:**

1. Partition: đơn vị song song, thứ tự.
2. Đọc không xoá, nhiều group đọc độc lập.
3. Xoá theo retention hoặc compaction.

## 1. Mỗi consumer group có offset riêng

Record cuối của P0 trong hình có offset 41, record tiếp theo sẽ được ghi vào 42. Số này chỉ có nghĩa trong P0.

Offset đã commit là record group sẽ đọc tiếp. `billing` ở 41 nên còn đúng một record, `analytics` ở 12 nên còn 30.

## 2. Group mới bắt đầu đọc từ offset nào

Group chưa commit lần nào thì Kafka nhìn `auto.offset.reset`. Đặt `earliest` thì nó đọc từ record cũ nhất còn giữ, kể cả khi group khác đã đọc hết. Mặc định là `latest`, chỉ lấy record tới sau.

## 3. Partition lưu trên đĩa bằng các file segment

Mỗi partition là một thư mục, bên trong có nhiều segment, mỗi segment gồm file log và file index. Hết hạn thì Kafka xoá cả file segment cũ, rẻ hơn xoá từng record.

## 4. Chọn retention hay log compaction

Retention giữ dữ liệu trong N ngày hoặc N GB, mặc định 7 ngày, hợp với log sự kiện như `OrderPlaced`. Compaction giữ bản mới nhất của mỗi key, hợp với trạng thái hiện tại như cấu hình hay profile. Cần lịch sử thì chọn retention, vì compaction bỏ dần các bản cũ.

## Câu hỏi nối tiếp

- **Muốn đọc lại từ một thời điểm thì sao?** Dừng group rồi chạy `kafka-consumer-groups --reset-offsets --to-datetime`, thêm `--execute` để áp dụng thật.
- **Retention nên dài bao nhiêu?** Dài hơn lần consumer chết lâu nhất bạn chịu được, ví dụ qua một kỳ nghỉ.
- **Bẫy:** Nghĩ Kafka xoá message khi đã có người đọc, rồi đặt retention thật ngắn. Consumer chết lâu hơn hạn đó là mất phần chưa đọc.
