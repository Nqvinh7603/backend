---
title: "ISR, high watermark và unclean leader election là gì, và Kafka không fsync trước khi ACK thì sao gọi là bền?"
level: senior
access: max
order: 330
subtopic: producer
tier: extended
tags: [kafka, isr, durability, replication]
posts: [kafka-vi-sao-nhanh-va-ben, cau-hinh-kafka-theo-muc-tieu]
related: [kafka-producer-no-message-loss-config, why-kafka-is-fast, kafka-partition-count-sizing]
quiz:
  question: "Topic RF=3, `min.insync.replicas=2`, producer `acks=all`. Hai follower rớt khỏi ISR, chỉ còn leader. Lệnh ghi mới thế nào?"
  options:
    - "Thành công, leader ghi trước rồi replica bắt kịp sau"
    - "Bị từ chối với lỗi `NotEnoughReplicas`"
    - "Thành công nhưng consumer không bao giờ đọc được"
    - "Kafka tự bật unclean election để có thêm replica"
  answer: 1
  why: "Với `acks=all`, leader chỉ nhận ghi khi ISR còn ít nhất `min.insync.replicas` bản; chỉ còn 1 nên producer nhận `NotEnoughReplicas`. Đó là đánh đổi sẵn sàng lấy độ bền."
  wrong:
    - "Đó là hành vi của `acks=1`. Với `acks=all`, leader đòi ISR có đủ `min.insync.replicas` bản rồi mới nhận ghi."
    - "Lệnh ghi bị từ chối ngay từ đầu, nên không có record nào được ghi rồi treo ở đó."
    - "Unclean election là cấu hình chọn leader ngoài ISR khi leader chết. Nó không tự bật và không tạo thêm replica."
---

## Trả lời ngắn

**ISR** là các replica **theo kịp leader**; **high watermark** là offset mà **mọi replica ISR đã có**, consumer chỉ đọc tới đó. Kafka **bền nhờ nhiều bản sao**, không nhờ ghi đĩa ngay từng message.

```mermaid
flowchart TB
  P["Producer acks=all"] -->|"ghi offset 42"| L
  subgraph B["Partition orders-0, RF=3"]
    L["Broker 1 leader: tới 42"]
    F1["Broker 2 ISR: tới 42"]
    F2["Broker 3 ISR: tới 40"]
  end
  L -->|"chép"| F1
  L -->|"chép"| F2
  B -->|"HW = 40"| C["Consumer chỉ đọc tới 40"]
  L -.->|"ack khi cả ISR có 42"| P
```

**3 ý phải nói:**

1. Consumer chỉ đọc tới high watermark.
2. `acks=all`, RF=3, `min.insync.replicas=2`.
3. Unclean election có thể mất dữ liệu.

## 1. Vì sao Kafka không fsync từng message?

Giống chép tài liệu quan trọng ra ba máy khác nhau: một máy hỏng vẫn còn hai bản, khỏi phải in ra giấy sau mỗi dòng.

Ghi vào **page cache** của OS rồi replicate sang các broker khác. Mất một máy thì bản sao trên máy khác vẫn còn.

## 2. ISR và `min.insync.replicas` hoạt động ra sao?

- Replica không kịp fetch trong `replica.lag.time.max.ms` (30 giây) bị loại khỏi ISR.
- Với `acks=all`, leader chỉ nhận ghi khi ISR còn **ít nhất `min.insync.replicas`** bản.
- RF=3, min ISR=2, mà chỉ còn leader: ghi bị từ chối với `NotEnoughReplicas`. Đó là chọn bền thay vì sẵn sàng.

## 3. High watermark bảo vệ gì?

Consumer không đọc được message mà chưa đủ replica có. Nếu leader chết, leader mới (từ ISR) chắc chắn có mọi thứ consumer đã thấy.

**Unclean leader election** cho replica ngoài ISR làm leader: sẵn sàng hơn nhưng **mất message đã ACK**.

## Câu hỏi nối tiếp

- **Theo dõi gì?** `UnderReplicatedPartitions`, `UnderMinIsrPartitionCount`; đặt replica khác rack (`broker.rack`).
- **Replica bị loại khỏi ISR vì sao?** Đĩa chậm, GC, mạng chập chờn.
- **Bẫy:** "RF=3 chịu mất 2 broker mà vẫn ghi." Với `min.insync.replicas=2` chỉ chịu mất 1.
