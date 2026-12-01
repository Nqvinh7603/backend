---
title: "Consumer group trong Kafka hoạt động thế nào và khi nào xảy ra rebalance?"
level: junior
access: free
order: 230
subtopic: kafka-core
tags: [kafka, consumer-group, rebalance]
posts: [kafka-consumer-group-rebalance-va-liveness, kafka-vi-sao-nhanh-va-ben, cau-hinh-kafka-theo-muc-tieu]
related: [kafka-rebalance-protocols, kafka-consumer-liveness-max-poll, queue-vs-pubsub-push-pull]
quiz:
  question: "Topic có 6 partition, một group chạy 8 consumer cùng `group.id`. Điều gì xảy ra?"
  options:
    - "8 consumer chia đều, mỗi consumer nhận 3/4 partition"
    - "6 consumer mỗi cái một partition, 2 consumer ngồi chơi"
    - "Mỗi consumer đọc cả 6 partition, mỗi message tới 8 nơi"
    - "Kafka tự tạo thêm 2 partition cho đủ số consumer"
  answer: 1
  why: "Trong một group, mỗi partition chỉ giao cho một consumer, nên consumer hữu ích tối đa bằng số partition. Một message tới nhiều nơi là hành vi giữa các group khác nhau."
---

## Trả lời ngắn

Các consumer **cùng `group.id`** chia nhau partition: **mỗi partition chỉ một consumer** trong group, nên consumer hữu ích **≤ số partition**. **Rebalance** xảy ra khi thành viên vào/ra, bị coi là chết, hoặc số partition/subscription thay đổi.

```mermaid
flowchart TD
  T["Topic: 4 partition"] --> G["Group A: 2 consumer"]
  T --> H["Group B: 1 consumer"]
  G --> A1["C1 đọc P0, P1"]
  G --> A2["C2 đọc P2, P3"]
  H --> B1["C3 đọc P0–P3"]
```

**3 ý phải nói:**

1. Trong một group, **mỗi partition một consumer**; consumer nhiều hơn số partition thì **ngồi chơi**.
2. **Group khác nhau đọc độc lập**, mỗi group một offset riêng; mỗi ứng dụng một **`group.id`**.
3. **Rebalance** khi vào/ra group, mất heartbeat, quá `max.poll.interval.ms`, đổi số partition; **eager** dừng cả group, **cooperative/KIP-848** chỉ dời phần cần.

## 1. Phân chia partition trông thế nào?

```text
topic orders (6 partition), group billing
  consumer A: p0, p1
  consumer B: p2, p3
  consumer C: p4
  consumer D: p5
```

- **Hai consumer cùng group không đọc cùng partition**: đó là cách Kafka giữ thứ tự trong partition.
- **Group khác nhau đọc độc lập**, mỗi group có offset riêng.
- **Consumer thứ 7** với 6 partition ngồi không: thêm quá số partition không tăng throughput.

## 2. Hai service dùng chung `group.id` thì sao?

**Lỗi hay gặp.** Service email và service analytics cùng group thì **mỗi message chỉ tới một trong hai**: mỗi bên mất khoảng một nửa dữ liệu. Subscribe topic khác nhau trong cùng group thì rebalance của bên này vẫn làm bên kia dừng.

Quy ước: **một ứng dụng logic = một `group.id` riêng**.

## 3. Rebalance tốn gì?

| Giao thức | Hành vi |
|---|---|
| Eager (cũ) | Mọi consumer nhả hết partition, dừng xử lý, nhận lại phân công: "stop-the-world" vài giây tới vài chục giây |
| Cooperative / KIP-848 | Chỉ di chuyển partition cần thiết |

Rebalance cũng là lúc **dễ xử lý trùng** nếu offset chưa commit.

## Câu hỏi nối tiếp

- **Giảm rebalance khi deploy?** `group.instance.id` (static membership) + `session.timeout.ms` đủ lớn, cooperative assignor.
- **Theo dõi gì?** Số lần rebalance như một metric; rebalance liên tục là triệu chứng consumer xử lý quá chậm.
- **Bẫy:** "Thêm consumer luôn tăng tốc." Bị giới hạn bởi số partition.
