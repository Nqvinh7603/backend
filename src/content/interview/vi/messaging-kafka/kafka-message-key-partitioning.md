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
    - "Nhiều key sang partition khác, thứ tự có thể sai lúc chuyển tiếp"
    - "Không làm được, số partition cố định sau khi tạo topic"
  answer: 2
  why: "Partition = `murmur2(key) % N`, đổi N là đổi ánh xạ, và dữ liệu cũ không được di chuyển. Số partition tăng được nhưng không giảm được."
  wrong:
    - "Kafka không di chuyển record đã ghi. Dữ liệu cũ nằm nguyên ở partition cũ."
    - "Kafka không lưu ánh xạ nào. Partition được tính lại từ hash của key và số partition mới."
    - "Số partition tăng được trên topic đang chạy. Chỉ có giảm là không được."
---

## Trả lời ngắn

Record có key thì vào partition `murmur2(key) % N`, nên cùng key thì cùng partition và giữ thứ tự. Record không key được gom theo batch, không giữ thứ tự. Tăng số partition làm nhiều key đổi chỗ.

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

## 1. `send()` tính ra partition ngay ở producer

```java
producer.send(new ProducerRecord<>("orders", "order-7", event));
```

Producer băm chuỗi `order-7` bằng murmur2, chia lấy dư cho số partition rồi gửi thẳng tới đó. Kafka không lưu bảng "key nào ở đâu", lần nào cũng tính lại. Bỏ key đi thì producer dồn record vào một partition cho đầy batch rồi mới đổi sang partition khác.

## 2. Tăng partition làm đổi ánh xạ key

Giả sử hash của một key là 19. Với 6 partition nó vào P1, với 12 partition nó vào P7. Trung bình một nửa số key đổi chỗ như vậy.

Record cũ vẫn nằm ở P1. Nếu consumer của P1 đang chậm, event `paid` ở P7 có thể được xử lý trước event `created`.

Tốt nhất là chọn dư partition từ lúc tạo topic. Buộc phải đổi thì:

1. Tạo topic mới với số partition mong muốn.
2. Dừng producer, chờ consumer đọc hết topic cũ.
3. Chuyển cả hai sang topic mới.

Giảm partition cũng phải làm vậy.

## 3. Hot key làm lệch tải partition

Lấy `country` làm key thì hầu hết đơn trong nước dồn vào một partition, thêm consumer cũng không đỡ. Chọn key theo thứ cần thứ tự, như `orderId`. Key nóng mà không cần thứ tự thì gắn thêm hậu tố (salt) để rải ra.

## Câu hỏi nối tiếp

- **Key `null` có giữ thứ tự không?** Không. Sticky partitioner chỉ lo cho batch đầy.
- **Tự viết partitioner được không?** Được, nhưng mọi producer ghi vào topic phải dùng chung một cách tính.
- **Bẫy:** Tăng partition trên topic có key rồi coi như xong. Lệnh không báo lỗi gì, còn thứ tự vỡ ở những đơn đang dở.
