---
title: "ISR, high watermark và unclean leader election là gì, và Kafka không fsync trước khi ACK thì sao gọi là bền?"
level: senior
access: pro
order: 330
subtopic: producer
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
---

## Trả lời ngắn

**ISR** là các replica **theo kịp leader** (trong `replica.lag.time.max.ms`, mặc định 30 giây); **high watermark** là offset mà **mọi replica ISR đã có**, consumer chỉ đọc tới đó. Kafka **bền nhờ replication, không nhờ fsync**.

```mermaid
flowchart TD
  P["Producer acks=all"] --> L["Leader có offset 0–9"]
  L --> F1["Follower 1 có 0–9"]
  L --> F2["Follower 2 có 0–7"]
  F1 --> HW["HW = 8: đọc tới offset 7"]
  F2 --> HW
```

**3 ý phải nói:**

1. **ISR** = replica theo kịp leader; **HW** = offset mọi ISR đã có, consumer chỉ đọc tới HW.
2. Bền nhờ **nhiều bản sao trong page cache**, không nhờ fsync: **`acks=all` + RF=3 + `min.insync.replicas=2`**.
3. **Unclean leader election** cho replica ngoài ISR làm leader: **sẵn sàng hơn nhưng mất message đã ACK**.

## 1. Vì sao Kafka không fsync mỗi message?

- Kafka để **OS flush page cache** (mặc định không ép `flush.messages`).
- **Broker crash** (process chết) không mất page cache; chỉ **mất điện máy** mới mất.
- RF=3 rải trên 3 rack/AZ: muốn mất message đã ACK phải **mất điện đồng thời nhiều zone** trước khi flush.

Kafka 4.0 chạy KRaft; recovery dựa trên **leader epoch** để cắt log của replica cũ cho khớp leader mới, tránh lệch dữ liệu sau failover.

## 2. High watermark bảo vệ gì?

```text
leader:   0 1 2 3 4 5     LEO=6
follower: 0 1 2 3         LEO=4
HW = 4 → consumer đọc tới offset 3
```

Nếu consumer đọc được phần chưa replicate, rồi leader chết và leader mới không có các offset đó, consumer sẽ thấy **dữ liệu "biến mất"**. HW ngăn điều này.

## 3. Bền và sẵn sàng xung đột thế nào?

| Cấu hình | Bền | Sẵn sàng |
|---|---|---|
| `min.insync.replicas=2`, RF=3 | Mất 1 broker không mất dữ liệu | Mất 2 broker thì từ chối ghi |
| `unclean.leader.election.enable=true` | Có thể mất message đã ACK | Partition sống lại ngay |
| `acks=1` | Mất khi leader chết | Chỉ cần leader là ghi được |

Unclean election chỉ hợp cho **dữ liệu chịu mất** (log, metric). Thanh toán: giữ `false`, chấp nhận partition offline tới khi replica trong ISR quay lại.

## Câu hỏi nối tiếp

- **Replica bị loại khỏi ISR khi nào?** Không fetch kịp trong `replica.lag.time.max.ms`: đĩa chậm, GC, mạng.
- **Theo dõi gì?** `UnderReplicatedPartitions`, `UnderMinIsrPartitionCount`; đặt rack awareness (`broker.rack`).
- **Bẫy:** "RF=3 chịu mất 2 broker mà vẫn ghi." Với `min.insync.replicas=2` chỉ chịu mất 1.
