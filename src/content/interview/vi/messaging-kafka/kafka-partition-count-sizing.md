---
title: "Bạn chọn số partition cho một topic mới thế nào, và có nên tạo thật nhiều partition cho chắc không?"
level: senior
access: pro
order: 250
subtopic: kafka-core
tags: [kafka, partitions, capacity-planning]
posts: [cau-hinh-kafka-theo-muc-tieu, kafka-so-partition-lag-va-tac-vu-dai]
related: [kafka-message-key-partitioning, kafka-consumer-lag-scaling, kafka-isr-high-watermark-durability]
quiz:
  question: "Mục tiêu 60 MB/s; một consumer xử lý được 5 MB/s, một partition ghi được 10 MB/s. Cần tối thiểu bao nhiêu partition, trước khi nhân hệ số tăng trưởng?"
  options:
    - "6, theo sức của một partition"
    - "12, theo sức của một consumer"
    - "60, mỗi MB/s một partition"
    - "18, cộng cả hai con số 6 và 12"
  answer: 1
  why: "Lấy số lớn hơn giữa throughput / sức partition (6) và throughput / sức consumer (12), vì mỗi partition chỉ có một consumer trong group. Sau đó mới nhân hệ số tăng trưởng."
---

## Trả lời ngắn

**Tính từ throughput mục tiêu**: lấy số lớn hơn giữa throughput / sức một partition và throughput / sức một consumer, rồi **nhân hệ số tăng trưởng 2–3 năm**. **Đừng tạo thật nhiều**: thường **6–60 partition** là đủ cho topic nghiệp vụ.

```mermaid
flowchart TD
  T["Throughput mục tiêu"] --> A["Chia sức một partition"]
  T --> B["Chia sức một consumer"]
  A --> M["Lấy số lớn hơn"]
  B --> M
  M --> G["Nhân hệ số tăng trưởng"]
  G --> N["Chọn số dễ chia"]
```

**3 ý phải nói:**

1. Partition ≥ **throughput / sức một consumer** (và một partition); đo sức consumer bằng **load test** trước khi chốt.
2. **Nhân hệ số tăng trưởng** vì tăng partition sau này **phá thứ tự theo key**; chọn số **chia hết cho nhiều số**.
3. Quá nhiều partition: **batch nhỏ, failover chậm, rebalance nặng**, tốn file handle và bộ nhớ.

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

## Câu hỏi nối tiếp

- **Consumer nhiều hơn partition thì sao?** Phần dư ngồi không.
- **Trả lời sao cho thuyết phục?** Đưa phép tính cụ thể, không đưa con số cảm tính.
- **Bẫy:** "Nhiều partition hơn luôn nhanh hơn." Qua một ngưỡng, latency và chi phí vận hành tăng nhanh hơn throughput.
