---
title: "Consumer lag là gì, đo thế nào, và khi lag tăng bạn có thêm consumer ngay không?"
level: mid
access: pro
order: 450
subtopic: consumer
tags: [kafka, consumer-lag, monitoring]
posts: [kafka-so-partition-lag-va-tac-vu-dai, cau-hinh-kafka-theo-muc-tieu]
related: [kafka-partition-count-sizing, kafka-consumer-liveness-max-poll, kafka-message-key-partitioning]
quiz:
  question: "Lag tăng dần. Topic 12 partition, đang chạy 12 consumer, và lag dồn gần hết vào một partition. Việc đầu tiên nên làm là gì?"
  options:
    - "Thêm 12 consumer để gấp đôi tốc độ xử lý"
    - "Tăng lên 24 partition rồi thêm consumer"
    - "Coi là hot partition: xem phân bố key, đổi key hoặc salt"
    - "Tăng `max.poll.records` để mỗi lần kéo nhiều hơn"
  answer: 2
  why: "Consumer đã bằng số partition và lag dồn vào một chỗ, nên thêm consumer hay partition không chia được tải của một key nóng. Phải chẩn đoán phân bố trước, rồi xử lý key."
  wrong:
    - "Đã có 12 consumer cho 12 partition. 12 consumer thêm vào sẽ không được giao partition nào."
    - "Mọi record cùng key vẫn vào một partition. Thêm partition không chia được tải của key nóng, lại còn đổi ánh xạ key."
    - "Kéo nhiều record hơn mỗi lần không làm xử lý nhanh hơn, lại dễ vượt `max.poll.interval.ms`."
---

## Trả lời ngắn

Lag là số message còn chờ, bằng log end offset trừ offset đã commit. Lag tăng thì xem nó dồn ở partition nào trước. Thêm consumer chỉ có ích khi tải chia đều và còn partition.

```mermaid
flowchart TB
  subgraph T["Topic orders"]
    P0["P0: cuối log 1.000"]
    P1["P1: cuối log 9.000"]
  end
  P0 -->|"commit 990, lag 10"| C1["Consumer 1"]
  P1 -->|"commit 2.000, lag 7.000"| C2["Consumer 2: hot key"]
  C3["Consumer 3: thừa, ngồi chơi"]
  C1 --> DB["DB phía sau"]
  C2 --> DB
```

**3 ý phải nói:**

1. Lag quy ra thời gian.
2. Chẩn đoán trước khi scale.
3. Hot partition thì sửa key.

## 1. Đo consumer lag từng partition

`kafka-consumer-groups --describe` in lag của từng partition. Với P1 trong hình, cuối log là 9.000, group mới commit tới 2.000, vậy còn 7.000 message chờ. Consumer xử lý 100 message mỗi giây thì cần 70 giây để hết, chưa kể message mới vào.

Theo dõi lâu dài thì lấy metric `records-lag-max` của consumer, hoặc dùng Burrow. Cảnh báo khi lag tăng liên tục nhiều phút, đừng theo ngưỡng cố định.

## 2. Tìm nguyên nhân lag trước khi thêm consumer

Lag tăng đều thì xem DB hoặc API phía sau có chậm đi không, group có rebalance liên tục không. Phía sau vẫn khoẻ và lưu lượng tăng thật thì mới thêm consumer, tối đa bằng số partition.

Chỉ một partition lag thường do một message hỏng bị thử lại mãi, hoặc một key quá đông.

## 3. Xử lý hot partition

Key là `customerId`, một khách chiếm 40% message thì cả 40% vào một partition. Tăng partition cũng không tách được, vì cùng key vẫn về cùng chỗ.

Chỉ cần thứ tự trong từng đơn thì đổi key sang `orderId`. Cách khác là salt, thêm hậu tố vào key để rải ra vài partition, nhưng mất thứ tự của khách đó. Khách quá lớn thì tách topic.

## Câu hỏi nối tiếp

- **Autoscale theo lag được không?** Được, KEDA làm việc này. Đặt trần bằng số partition và đừng vượt sức DB phía sau.
- **Lag bằng 0 là tốt?** Chưa chắc. Đẩy việc sang thread khác mà để auto-commit thì offset có thể đi trước phần xử lý.
- **Bẫy:** DB đang chậm mà thêm consumer thì DB càng chậm, lag càng tăng.
