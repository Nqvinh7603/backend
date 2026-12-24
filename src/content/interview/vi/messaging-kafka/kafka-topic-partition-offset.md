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

**Topic** chia thành **partition**; mỗi partition là **log chỉ ghi nối đuôi**, **offset** là vị trí record. Kafka **không xoá khi đọc**: chỉ xoá theo **retention** hoặc **compaction**.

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

## 1. Topic, partition, offset nằm ra sao?

Giống cuốn sổ nhật ký: chỉ viết thêm ở cuối, mỗi dòng có số thứ tự. Ai đọc thì tự kẹp thẻ đánh dấu chỗ mình đọc tới, sổ không bị xé trang.

- Offset chỉ có nghĩa **trong một partition**.
- Mỗi group lưu offset riêng, nên group mới (`auto.offset.reset=earliest`) đọc lại được mọi thứ còn trong retention.

## 2. Trên đĩa lưu thế nào?

Mỗi partition là một thư mục gồm nhiều **segment** (file log + index). Xoá dữ liệu cũ chỉ là xoá cả file segment, rất rẻ.

## 3. Retention và compaction khác nhau ra sao?

| | Retention | Compaction |
|---|---|---|
| Giữ gì | dữ liệu trong N ngày hoặc N GB | bản mới nhất của mỗi key |
| Hợp với | log sự kiện | trạng thái hiện tại (cấu hình, profile) |

## Câu hỏi nối tiếp

- **Đọc lại dữ liệu thế nào?** Reset offset: `kafka-consumer-groups --reset-offsets --to-datetime`.
- **Retention nên dài bao nhiêu?** Đủ bù sự cố consumer lâu nhất có thể, ví dụ một kỳ nghỉ cuối tuần.
- **Bẫy:** "Kafka xoá message khi consumer đã đọc, như một queue." Đọc không làm thay đổi log.
