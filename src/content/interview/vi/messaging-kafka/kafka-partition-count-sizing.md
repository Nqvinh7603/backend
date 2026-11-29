---
title: "Bạn chọn số partition cho một topic mới thế nào, và có nên tạo thật nhiều partition cho chắc không?"
level: senior
access: pro
order: 250
subtopic: kafka-core
tags: [kafka, partitions, capacity-planning]
posts: [cau-hinh-kafka-theo-muc-tieu, kafka-so-partition-lag-va-tac-vu-dai]
related: [kafka-message-key-partitioning, kafka-consumer-lag-scaling, kafka-isr-high-watermark-durability]
---

## Trả lời ngắn

**Tính từ throughput mục tiêu**: số partition ≥ max(throughput / sức một partition phía producer, throughput / sức một consumer xử lý), rồi **nhân hệ số tăng trưởng 2–3 năm**, vì tăng về sau sẽ **phá thứ tự theo key**. **Đừng tạo thật nhiều**: mỗi partition tốn file handle, bộ nhớ, thời gian failover, làm rebalance và latency tệ hơn. Thực tế **6–60 partition** cho phần lớn topic nghiệp vụ.

## 1. Tính cho một topic thanh toán mới thế nào?

```text
Đỉnh hiện tại 3.000 msg/s, ×3 trong 2 năm   = 9.000 msg/s
Một consumer (gọi DB ~5 ms/record, tuần tự)   ≈ 200 msg/s
Cần song song                                 = 45 consumer
Một partition ghi được vài MB/s               → không phải nút thắt
Chọn                                          = 48 hoặc 60
```

- **48 hoặc 60** chia hết cho nhiều số, dễ chia đều cho 6, 12, 24 consumer.
- **Key** = `paymentId` hoặc `accountId` tuỳ đơn vị cần thứ tự; kiểm phân bố key không lệch.
- **RF=3**, `min.insync.replicas=2`.

Muốn ít partition hơn: **tăng song song bên trong consumer theo key** (parallel consumer) thay vì tăng partition.

## 2. Quá nhiều partition tốn gì?

| Chi phí | Chi tiết |
|---|---|
| Broker | Mỗi partition × RF là các replica có segment, index, file handle |
| Failover | Phải bầu leader cho mọi partition của broker chết; KRaft nhanh hơn ZooKeeper cũ nhiều nhưng vẫn tỉ lệ |
| Producer | Batch chia theo partition: nhiều partition thì batch nhỏ, nén kém, buffer tăng |
| Consumer | Rebalance và assignment lớn hơn, nhiều fetch session |

Hướng dẫn chung: **vài nghìn partition (tính cả replica) mỗi broker** là thoải mái. KRaft (từ Kafka 4.0 là chế độ duy nhất) cho cluster tới hàng trăm nghìn hoặc triệu partition, nhưng đó là **giới hạn, không phải mục tiêu**.

## Tóm tắt

- Partition ≥ throughput / sức một consumer (và một partition).
- Nhân hệ số tăng trưởng; tăng sau này phá thứ tự key.
- Chọn số chia hết cho nhiều số.
- Quá nhiều partition: batch nhỏ, failover chậm, rebalance nặng.
- Đo sức một consumer bằng load test trước khi chốt.

## Câu hỏi nối tiếp

- **Consumer nhiều hơn partition thì sao?** Phần dư ngồi không.
- **Trả lời sao cho thuyết phục?** Đưa phép tính cụ thể, không đưa con số cảm tính.
- **Bẫy:** "Nhiều partition hơn luôn nhanh hơn." Qua một ngưỡng, latency và chi phí vận hành tăng nhanh hơn throughput.
