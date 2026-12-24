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

**Lag** là số message chưa được xử lý: **log end offset trừ offset đã commit**, nên quy ra **giây**. Lag tăng thì **chẩn đoán trước rồi mới scale**; thêm consumer chỉ giúp khi tải chia đều.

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

## 1. Chẩn đoán thế nào?

Giống hàng chờ ở siêu thị dài ra: có thể do thiếu quầy, nhưng cũng có thể một quầy kẹt vì một khách mua cả xe hàng.

- Xem lag **theo từng partition**: dồn một chỗ hay đều?
- Có **rebalance** liên tục không?
- **Downstream** (DB, API) có chậm đi không?
- Lưu lượng vào có tăng thật không, hay có **message hỏng** làm kẹt?

## 2. Một key chiếm 40% lưu lượng thì sao?

Mọi message cùng key vào một partition, nên chỉ một consumer gánh. Thêm consumer hay partition đều không chia được.

- Đổi key mịn hơn, hoặc **salt** (thêm hậu tố ngẫu nhiên) nếu không cần thứ tự tuyệt đối.
- Tách khách lớn sang topic riêng.

## 3. Đo lag bằng gì?

`kafka-consumer-groups --describe`, Burrow, metric `records-lag-max`. Cảnh báo theo **xu hướng tăng liên tục**, không theo một ngưỡng cố định.

## Câu hỏi nối tiếp

- **Autoscale theo lag được không?** Được (KEDA), nhưng chặn trên bằng số partition và sức chịu downstream.
- **Lag bằng 0 là tốt?** Chưa chắc: auto-commit với xử lý async có thể commit mà chưa xử lý.
- **Bẫy:** "Lag tăng là thiếu consumer." Rất thường là downstream chậm hoặc phân bố lệch.
