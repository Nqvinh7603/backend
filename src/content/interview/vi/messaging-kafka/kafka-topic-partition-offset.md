---
title: "Topic, partition và offset trong Kafka là gì, và Kafka giữ message bao lâu?"
level: junior
access: free
order: 210
subtopic: kafka-core
tags: [kafka, partition, offset, retention]
posts: [kafka-vi-sao-nhanh-va-ben]
related: [kafka-message-key-partitioning, kafka-consumer-group-basics, why-kafka-is-fast]
---

## Trả lời ngắn

**Topic** là một luồng sự kiện có tên. Mỗi topic chia thành nhiều **partition**; mỗi partition là một **log chỉ ghi nối đuôi**, có thứ tự, được replicate trên nhiều broker. **Offset** là số thứ tự của record **trong một partition**, và consumer tự nhớ mình đọc tới đâu. Kafka **không xoá message khi đọc**: nó giữ theo **retention** (thời gian hoặc dung lượng) hoặc **compaction** theo key.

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

## Tóm tắt

- Topic = luồng có tên; partition = log nối đuôi có thứ tự.
- Offset = vị trí trong một partition.
- Partition là đơn vị song song và đơn vị thứ tự.
- Đọc không xoá; retention hoặc compaction mới xoá.
- Segment giúp xoá dữ liệu cũ rẻ.

## Câu hỏi nối tiếp

- **Replay dữ liệu thế nào?** Reset offset của group: `kafka-consumer-groups --reset-offsets --to-datetime`.
- **Retention nên dài bao nhiêu?** Đủ bù sự cố consumer dài nhất có thể (ví dụ một kỳ nghỉ cuối tuần). Tiered storage (early access từ Kafka 3.6, sẵn sàng production từ 3.9) giữ dữ liệu lâu trên object storage.
- **Bẫy:** "Kafka xoá message khi consumer đã đọc, như một queue." Đọc không làm thay đổi log.
