---
title: "Kafka chọn partition cho record thế nào, và thay đổi số partition của topic đang chạy có vấn đề gì?"
level: junior
access: pro
order: 220
subtopic: kafka-core
tags: [kafka, partitioning, message-key]
posts: [kafka-producer-ben-trong, kafka-vi-sao-nhanh-va-ben, kafka-so-partition-lag-va-tac-vu-dai]
related: [kafka-topic-partition-offset, kafka-ordering-guarantees, kafka-partition-count-sizing]
quiz:
  question: "Topic 6 partition, key là `orderId`, thứ tự theo đơn đang đúng. Đội tăng lên 12 partition. Ảnh hưởng là gì?"
  options:
    - "Không gì, Kafka chuyển dữ liệu cũ theo ánh xạ mới"
    - "Key giữ partition cũ vì Kafka nhớ ánh xạ của từng key"
    - "Nhiều key sang partition khác, thứ tự có thể vỡ lúc chuyển tiếp"
    - "Không làm được, số partition cố định sau khi tạo topic"
  answer: 2
  why: "Partition = `murmur2(key) % N`, đổi N là đổi ánh xạ, và dữ liệu cũ không được di chuyển. Số partition tăng được nhưng không giảm được."
  wrong:
    - "Kafka không di chuyển record đã ghi. Dữ liệu cũ nằm nguyên ở partition cũ."
    - "Kafka không lưu ánh xạ nào. Partition được tính lại từ hash của key và số partition mới."
    - "Số partition tăng được trên topic đang chạy. Chỉ có giảm là không được."
---

## Trả lời ngắn

Record **có key** vào partition **`murmur2(key) % N`**: cùng key cùng partition nên **giữ thứ tự**. Không key thì gom theo batch, **không giữ thứ tự**. Tăng số partition thì **key đổi partition**.

```mermaid
flowchart LR
  A["order-7: created"] -->|"murmur2 mod 3 = 1"| P1
  B["order-7: paid"] -->|"cùng key"| P1
  C["order-6: created"] -->|"mod 3 = 0"| P0
  N["Record không key"] -->|"sticky, dồn batch"| P2
  subgraph T["Topic orders, 3 partition"]
    P0["P0"]
    P1["P1: created, paid đúng thứ tự"]
    P2["P2"]
  end
```

**3 ý phải nói:**

1. Cùng key giữ thứ tự.
2. Tăng partition đổi ánh xạ key.
3. Số partition không giảm được.

## 1. Tăng partition gây gì?

Giống chia thư theo `số nhà % 6` vào 6 hộc. Đổi thành 12 hộc thì nhiều nhà sang hộc khác, thư cũ vẫn nằm ở hộc cũ.

- 6 lên 12 partition: nhiều key sang partition mới, dữ liệu cũ **không được di chuyển**.
- Lúc chuyển tiếp, event mới của một đơn có thể được xử lý trước event cũ còn nằm ở partition cũ: **vỡ thứ tự**.

## 2. Tăng an toàn hơn thế nào?

- Chọn số partition **dư ngay từ đầu** để khỏi phải tăng.
- Buộc phải đổi: tạo **topic mới**, dừng producer, chờ consumer đọc hết topic cũ rồi chuyển sang.
- Muốn giảm partition cũng phải tạo topic mới.

## 3. Một key quá nóng thì sao?

Mọi message của key đó dồn vào một partition. Chọn key theo **đơn vị cần thứ tự** (`orderId`), không theo thứ ít giá trị như `country`; key nóng thì thêm hậu tố (salt) nếu không cần thứ tự.

## Câu hỏi nối tiếp

- **Key null có giữ thứ tự không?** Không; sticky partitioner chỉ tối ưu batch.
- **Tự viết partitioner được không?** Được, nhưng mọi producer phải dùng cùng một cái.
- **Bẫy:** "Tăng partition là an toàn, không ảnh hưởng gì." Nó đổi ánh xạ key sang partition.
