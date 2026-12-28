---
title: "Consumer group trong Kafka hoạt động thế nào và khi nào xảy ra rebalance?"
level: junior
access: pro
order: 230
subtopic: kafka-core
tags: [kafka, consumer-group, rebalance]
posts: [kafka-consumer-group-rebalance-va-liveness, kafka-vi-sao-nhanh-va-ben, cau-hinh-kafka-theo-muc-tieu]
related: [kafka-rebalance-protocols, kafka-consumer-liveness-max-poll, queue-vs-pubsub-push-pull]
quiz:
  question: "Topic có 6 partition, một group chạy 8 consumer cùng `group.id`. Điều gì xảy ra?"
  options:
    - "8 consumer chia đều, mỗi consumer nhận 3/4 partition"
    - "6 consumer mỗi cái một partition, 2 consumer không có việc"
    - "Mỗi consumer đọc cả 6 partition, mỗi message tới 8 nơi"
    - "Kafka tự tạo thêm 2 partition cho đủ số consumer"
  answer: 1
  why: "Trong một group, mỗi partition chỉ giao cho một consumer, nên consumer hữu ích tối đa bằng số partition. Một message tới nhiều nơi là hành vi giữa các group khác nhau."
  wrong:
    - "Partition không chia nhỏ được. Mỗi partition giao trọn cho đúng một consumer trong group."
    - "Đó là hành vi của 8 group khác nhau. Cùng `group.id` thì mỗi message chỉ tới một consumer."
    - "Kafka không tự đổi số partition theo số consumer. Muốn thêm partition phải tự chạy lệnh."
---

## Trả lời ngắn

Các consumer cùng `group.id` chia nhau partition, mỗi partition chỉ giao cho một consumer trong group. Consumer nhiều hơn partition thì dư ra ngồi chơi. Thành viên hoặc số partition đổi thì chia lại (rebalance).

```mermaid
flowchart LR
  subgraph T["Topic orders"]
    P0["P0"]
    P1["P1"]
    P2["P2"]
  end
  subgraph G["Group billing"]
    C1["Consumer 1"]
    C2["Consumer 2"]
    C3["Consumer 3"]
    C4["Consumer 4: ngồi chơi"]
  end
  P0 --> C1
  P1 --> C2
  P2 --> C3
  T -.->|"đọc độc lập"| A["Group analytics: 1 consumer"]
```

**3 ý phải nói:**

1. Mỗi partition một consumer trong group.
2. Group khác nhau đọc độc lập.
3. Rebalance khi thành viên đổi.

## 1. Số consumer hữu ích tối đa bằng số partition

Topic có 6 partition, 3 consumer thì mỗi cái giữ 2. Tăng lên 6 thì mỗi cái còn 1, và tốc độ có thể gấp đôi nếu DB phía sau chịu được. Bật thêm 2 cái nữa thì chúng không được giao gì.

Partition không cắt đôi được, vì phải một consumer đọc thì mới giữ được thứ tự message. Kafka không tự tạo thêm partition, bạn phải tự chạy lệnh.

## 2. Mỗi ứng dụng cần một `group.id` riêng

Nếu billing và analytics dùng chung `group.id`, Kafka coi chúng là một nhóm và chia message cho cả hai. Đơn nào rơi vào partition của analytics thì billing không bao giờ thấy, mà chẳng có dòng lỗi nào.

Tách `group.id` thì mỗi group giữ offset riêng nên đều nhận đủ message.

## 3. Khi nào Kafka rebalance consumer group

Rebalance xảy ra khi:

- Một consumer vào hoặc rời group, ví dụ lúc deploy.
- Consumer ngừng gửi heartbeat.
- Hai lần `poll()` cách nhau quá `max.poll.interval.ms`, mặc định 5 phút.
- Topic được thêm partition.

Kiểu cũ, eager, bắt cả group nhả hết partition rồi mới chia lại, nên mọi consumer cùng dừng. Kiểu cooperative và giao thức mới KIP-848 chỉ dời những partition cần đổi chủ.

## Câu hỏi nối tiếp

- **Giảm rebalance khi deploy?** Đặt `group.instance.id` cố định cho từng instance. Quay lại trước session timeout thì nhận đúng partition cũ.
- **Rebalance liên tục báo hiệu gì?** Thường là xử lý một lượt `poll()` quá lâu nên consumer cứ bị loại.
- **Bẫy:** Thấy chậm là bật thêm consumer. Đã bằng số partition thì cái mới chỉ tốn máy và gây thêm rebalance.
