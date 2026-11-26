---
title: "ISR, high watermark và unclean leader election là gì, và Kafka không fsync trước khi ACK thì sao gọi là bền?"
level: senior
access: pro
order: 190
tags: [kafka, isr, durability, replication]
posts: [kafka-vi-sao-nhanh-va-ben, cau-hinh-kafka-theo-muc-tieu]
related: [kafka-producer-no-message-loss-config, why-kafka-is-fast, kafka-partition-count-sizing]
---

## Trả lời ngắn

ISR (in-sync replicas) là tập replica đang theo kịp leader trong `replica.lag.time.max.ms` (mặc định 30 giây). High watermark là offset lớn nhất đã được mọi replica trong ISR ghi; consumer chỉ đọc được tới đó. Kafka bền nhờ replication chứ không nhờ fsync: với `acks=all` và `min.insync.replicas=2`, message đã nằm trong page cache của ít nhất hai máy, xác suất cả hai mất điện cùng lúc rất thấp. Unclean leader election cho phép replica ngoài ISR lên làm leader: tăng sẵn sàng nhưng mất dữ liệu.

## Giải thích sâu

### Vì sao không fsync

Kafka để OS flush page cache (mặc định không ép `flush.messages`). Một broker crash (process chết) không mất page cache; chỉ mất điện máy mới mất. Với RF=3 rải trên 3 rack/AZ, để mất message đã ACK cần mất điện đồng thời ở nhiều zone trước khi flush. Kafka 4.0 dùng KRaft, và cơ chế recovery dựa trên leader epoch để cắt log của replica cũ cho khớp leader mới, tránh lệch dữ liệu sau failover.

### High watermark

```text
leader:   0 1 2 3 4 5     LEO=6
follower: 0 1 2 3         LEO=4
HW = 4 -> consumer đọc tới offset 3
```

Nếu consumer đọc được phần chưa replicate, rồi leader chết và replica mới không có các offset đó, consumer sẽ thấy dữ liệu "biến mất". HW ngăn điều này.

### Durability và availability xung đột

| Cấu hình | Bền | Sẵn sàng |
|---|---|---|
| `min.insync.replicas=2`, RF=3 | Chịu mất 1 broker mà không mất dữ liệu | Mất 2 broker thì từ chối ghi |
| `unclean.leader.election.enable=true` | Có thể mất message đã ACK | Partition sống lại ngay |
| `acks=1` | Mất khi leader chết | Ghi được chỉ cần leader |

Unclean election chỉ hợp cho dữ liệu chịu mất (log, metric) khi ưu tiên tiếp tục ghi. Với thanh toán, giữ `false` và chấp nhận partition offline đến khi replica trong ISR quay lại.

## Mẹo trả lời / Câu hỏi nối tiếp

- Hỏi tiếp: replica bị loại khỏi ISR khi nào? Không fetch kịp trong `replica.lag.time.max.ms`, do đĩa chậm, GC, mạng.
- Ý Senior: theo dõi `UnderReplicatedPartitions` và `UnderMinIsrPartitionCount`; đặt rack awareness (`broker.rack`).
- **Hiểu lầm thường gặp:** RF=3 là chịu được mất 2 broker khi vẫn ghi. Với `min.insync.replicas=2` thì chỉ chịu mất 1 mà vẫn ghi.
