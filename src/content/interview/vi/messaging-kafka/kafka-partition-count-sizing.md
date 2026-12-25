---
title: "Bạn chọn số partition cho một topic mới thế nào, và có nên tạo thật nhiều partition cho chắc không?"
level: senior
access: max
order: 250
subtopic: kafka-core
tier: extended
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
  wrong:
    - "6 partition thì chỉ có tối đa 6 consumer, xử lý được 30 MB/s, mới bằng một nửa mục tiêu."
    - "Một partition ghi được 10 MB/s và một consumer xử lý được 5 MB/s, nên 60 partition là thừa gấp 5."
    - "Hai giới hạn không cộng lại. Cùng số partition đó phải thoả cả hai, nên lấy số lớn hơn."
---

## Trả lời ngắn

**Tính từ throughput mục tiêu**: lấy số lớn hơn giữa throughput chia sức một partition và throughput chia sức một consumer, rồi **nhân hệ số tăng trưởng**. Đừng tạo thật nhiều: thường **6–60** là đủ.

```mermaid
flowchart TD
  T["Mục tiêu 60 MB/s"] --> A["Chia sức partition 10 MB/s = 6"]
  T --> B["Chia sức consumer 5 MB/s = 12"]
  A --> M["Lấy số lớn hơn: 12"]
  B --> M
  M --> G["Nhân hệ số tăng trưởng"]
```

**3 ý phải nói:**

1. Tính theo sức consumer và partition.
2. Nhân trước hệ số tăng trưởng.
3. Quá nhiều partition cũng tốn.

## 1. Tính cho một topic mới thế nào?

Giống mở quầy thu ngân: đếm khách mỗi giờ, chia cho sức một quầy, rồi chừa thêm cho mùa cao điểm.

- 60 MB/s, một partition ghi 10 MB/s: cần 6. Một consumer xử lý 5 MB/s: cần 12.
- Mỗi partition chỉ một consumer trong group, nên lấy **12**.
- Nhân hệ số tăng trưởng 2–3 năm, vì tăng partition sau này **phá thứ tự theo key**.
- Đo sức consumer bằng **load test**, không đoán.

## 2. Quá nhiều partition tốn gì?

- Batch nhỏ hơn, nén kém hơn.
- Broker chết thì nhiều leader phải bầu lại, **failover chậm**.
- Rebalance nặng, tốn file handle và bộ nhớ.

Chọn số **chia hết cho nhiều số** (12, 24, 48) để chia đều khi số consumer thay đổi.

## Câu hỏi nối tiếp

- **Consumer nhiều hơn partition thì sao?** Phần dư ngồi không.
- **Trả lời sao cho thuyết phục?** Đưa phép tính cụ thể, không đưa con số cảm tính.
- **Bẫy:** "Nhiều partition hơn luôn nhanh hơn." Qua một ngưỡng, độ trễ và chi phí vận hành tăng nhanh hơn throughput.
