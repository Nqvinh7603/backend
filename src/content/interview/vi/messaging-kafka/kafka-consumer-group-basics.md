---
title: "Consumer group trong Kafka hoạt động thế nào và khi nào xảy ra rebalance?"
level: junior
access: pro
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
  wrong:
    - "Partition không chia nhỏ được. Mỗi partition giao trọn cho đúng một consumer trong group."
    - "Đó là hành vi của 8 group khác nhau. Cùng `group.id` thì mỗi message chỉ tới một consumer."
    - "Kafka không tự đổi số partition theo số consumer. Muốn thêm partition phải tự chạy lệnh."
---

## Trả lời ngắn

Các consumer **cùng `group.id`** chia nhau partition: **mỗi partition chỉ một consumer** trong group. Vì vậy số consumer hữu ích **không vượt số partition**; dư thì **ngồi chơi**.

```mermaid
flowchart LR
  subgraph T["Topic orders"]
    P0["P0"]
    P1["P1"]
    P2["P2"]
  end
  subgraph G["Group billing"]
    C1["Consumer 1"]
    C2["Consumer 2"]
    C3["Consumer 3"]
    C4["Consumer 4: ngồi chơi"]
  end
  P0 --> C1
  P1 --> C2
  P2 --> C3
  T -.->|"đọc độc lập"| A["Group analytics: 1 consumer"]
```

**3 ý phải nói:**

1. Mỗi partition một consumer trong group.
2. Group khác nhau đọc độc lập.
3. Rebalance khi thành viên đổi.

## 1. Phân chia partition trông thế nào?

Giống chia quầy thu ngân: mỗi quầy chỉ một nhân viên. Có 6 quầy mà gọi 8 người thì 2 người đứng chờ.

- 6 partition, 3 consumer: mỗi consumer 2 partition.
- 6 partition, 8 consumer: 6 làm việc, 2 ngồi chơi. Kafka không tự tạo thêm partition.

## 2. Hai service dùng chung `group.id` thì sao?

Chúng **chia nhau** message: mỗi message chỉ tới một trong hai service. Mỗi ứng dụng cần **một `group.id` riêng**; mỗi group giữ offset riêng nên đều nhận đủ mọi message.

## 3. Rebalance là gì, tốn gì?

**Rebalance** là chia lại partition khi consumer vào hoặc ra group, mất heartbeat, xử lý quá `max.poll.interval.ms`, hoặc topic thêm partition.

- Giao thức **eager** dừng cả group trong lúc chia lại.
- **Cooperative** và **KIP-848** chỉ dời phần cần dời.

## Câu hỏi nối tiếp

- **Giảm rebalance khi deploy?** `group.instance.id` (static membership) cùng cooperative assignor.
- **Rebalance liên tục báo hiệu gì?** Thường là consumer xử lý quá chậm, bị coi là chết.
- **Bẫy:** "Thêm consumer luôn tăng tốc." Bị giới hạn bởi số partition.
