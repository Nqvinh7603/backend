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

Lấy throughput mục tiêu chia cho sức một partition, rồi chia cho sức một consumer. Chọn số lớn hơn và nhân hệ số tăng trưởng. Phần lớn topic chỉ cần 6–60 partition.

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

## 1. Topic 60 MB/s cần ít nhất 12 partition

Load test cho hai con số: một partition ghi được 10 MB/s, một consumer xử lý được 5 MB/s. Phía ghi cần 60 / 10 = 6 partition. Phía đọc cần 60 / 5 = 12 consumer.

Trong một group, mỗi partition chỉ giao cho một consumer. Với 6 partition thì chỉ 6 consumer có việc, cả group xử lý được 30 MB/s. Vậy lấy 12.

## 2. Nhân hệ số tăng trưởng trước khi tạo topic

Dự kiến lưu lượng gấp đôi trong 2–3 năm thì tạo luôn 24 partition. Để sau này mới tăng từ 12 lên 24 thì key bị chia lại: đơn `A-17` đang ở partition 5 có thể chuyển sang partition 17, và event của đơn đó không còn chắc đúng thứ tự. Kafka cũng không cho giảm số partition.

Nên chọn số chia hết cho nhiều số. Với 24 partition thì 6, 8 hay 12 consumer đều chia hết.

## 3. Chi phí khi topic có quá nhiều partition

Cùng lượng message mà chia cho nhiều partition hơn thì mỗi batch nhỏ lại và nén kém đi. Broker chết thì nhiều partition phải bầu lại leader, nên phục hồi lâu hơn. Rebalance cũng nặng hơn, broker tốn thêm file handle và bộ nhớ.

## Câu hỏi nối tiếp

- **Consumer nhiều hơn partition thì sao?** Phần dư ngồi chờ, chỉ có việc khi consumer khác chết.
- **Chưa có số đo thì trả lời thế nào?** Nêu giả định về throughput, tính từ đó rồi load test để chỉnh lại.
- **Bẫy:** Tạo vài trăm partition cho chắc không làm topic nhỏ nhanh hơn. Batch nhỏ đi, độ trễ và công vận hành đều tăng.
