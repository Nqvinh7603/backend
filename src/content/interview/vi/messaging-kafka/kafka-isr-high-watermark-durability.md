---
title: "ISR, high watermark và unclean leader election là gì, và Kafka không fsync trước khi ACK thì sao gọi là bền?"
level: senior
access: pro
order: 330
subtopic: producer
tags: [kafka, isr, durability, replication]
posts: [kafka-vi-sao-nhanh-va-ben, cau-hinh-kafka-theo-muc-tieu]
related: [kafka-producer-no-message-loss-config, why-kafka-is-fast, kafka-partition-count-sizing]
---

## Trả lời ngắn

**ISR** (in-sync replicas, replica đồng bộ) là tập replica **theo kịp leader** trong `replica.lag.time.max.ms` (mặc định 30 giây). **High watermark** là offset lớn nhất mà **mọi replica trong ISR đã ghi**; consumer chỉ đọc tới đó. Kafka **bền nhờ replication, không nhờ fsync**: với `acks=all` và `min.insync.replicas=2`, message đã nằm trong page cache của **ít nhất hai máy**. **Unclean leader election** cho replica ngoài ISR lên làm leader: sẵn sàng hơn nhưng **mất dữ liệu**.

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

## Tóm tắt

- ISR = replica theo kịp leader.
- HW = offset mọi ISR đã có; consumer đọc tới đó.
- Bền nhờ nhiều bản sao, không nhờ fsync.
- `acks=all` + `min.insync.replicas=2` + RF=3 là cấu hình bền chuẩn.
- Unclean election đổi dữ liệu lấy sẵn sàng.

## Câu hỏi nối tiếp

- **Replica bị loại khỏi ISR khi nào?** Không fetch kịp trong `replica.lag.time.max.ms`: đĩa chậm, GC, mạng.
- **Theo dõi gì?** `UnderReplicatedPartitions`, `UnderMinIsrPartitionCount`; đặt rack awareness (`broker.rack`).
- **Bẫy:** "RF=3 chịu mất 2 broker mà vẫn ghi." Với `min.insync.replicas=2` chỉ chịu mất 1.
