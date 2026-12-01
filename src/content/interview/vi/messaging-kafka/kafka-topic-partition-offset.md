---
title: "Topic, partition và offset trong Kafka là gì, và Kafka giữ message bao lâu?"
level: junior
access: free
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
---

## Trả lời ngắn

**Topic** là luồng sự kiện có tên, chia thành **partition**; mỗi partition là **log chỉ ghi nối đuôi**, có thứ tự, và **offset** là vị trí của record trong partition đó. Kafka **không xoá khi đọc**: nó giữ theo **retention** hoặc **compaction**.

```mermaid
flowchart TD
  T["Topic orders"] --> P0["Partition 0: offset 0–5"]
  T --> P1["Partition 1: offset 0–3"]
  P0 -->|"group A đọc tới 4"| A["Consumer A"]
  P0 -->|"group B đọc tới 1"| B["Consumer B"]
```

**3 ý phải nói:**

1. **Partition** là log nối đuôi: **đơn vị song song và đơn vị thứ tự**; offset chỉ có nghĩa trong một partition.
2. **Đọc không xoá**: consumer tự nhớ offset, nên nhiều group đọc độc lập và **đọc lại được**.
3. Xoá theo **retention** (thời gian/dung lượng) hoặc **compaction** (giữ bản mới nhất mỗi key); chia **segment** để xoá dữ liệu cũ rẻ.

## 1. Topic, partition, offset nằm ra sao?

```text
topic orders
  partition 0: [0][1][2][3][4] ...   leader broker 1, replica 2,3
  partition 1: [0][1][2] ...         leader broker 2, replica 1,3
  partition 2: [0][1][2][3] ...      leader broker 3, replica 1,2
```

- **Partition là đơn vị song song** (mỗi consumer trong group đọc một số partition) và **đơn vị thứ tự** (chỉ có thứ tự trong partition).
- **Offset chỉ có nghĩa trong một partition**: offset 5 của partition 0 và 1 không liên quan nhau.
- Consumer group commit offset vào topic nội bộ **`__consumer_offsets`**.

## 2. Trên đĩa lưu thế nào?

Partition gồm các **segment** (mặc định 1 GB), kèm file index theo offset và timestamp. Retention **xoá nguyên segment cũ**, nên rất rẻ.

## 3. Retention và compaction khác nhau ra sao?

| Cấu hình | Ý nghĩa |
|---|---|
| `retention.ms` (mặc định 7 ngày) | Xoá segment cũ hơn ngưỡng |
| `retention.bytes` | Giới hạn dung lượng mỗi partition |
| `cleanup.policy=compact` | Giữ bản mới nhất cho mỗi key; tombstone (value null) để xoá |

- Consumer chưa đọc mà message đã hết retention thì **mất**; lúc đó `auto.offset.reset` quyết định đọc từ đầu hay cuối phần còn lại.
- **Compaction** hợp cho topic trạng thái (profile user, cấu hình) để consumer mới dựng lại state.

## Câu hỏi nối tiếp

- **Replay dữ liệu thế nào?** Reset offset của group: `kafka-consumer-groups --reset-offsets --to-datetime`.
- **Retention nên dài bao nhiêu?** Đủ bù sự cố consumer dài nhất có thể (ví dụ một kỳ nghỉ cuối tuần). Tiered storage (early access từ Kafka 3.6, sẵn sàng production từ 3.9) giữ dữ liệu lâu trên object storage.
- **Bẫy:** "Kafka xoá message khi consumer đã đọc, như một queue." Đọc không làm thay đổi log.
