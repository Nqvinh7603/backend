---
title: "ISR, high watermark và unclean leader election là gì, và Kafka không fsync trước khi ACK thì sao gọi là bền?"
level: senior
access: max
order: 330
subtopic: producer
tier: extended
tags: [kafka, isr, durability, replication]
posts: [kafka-vi-sao-nhanh-va-ben, cau-hinh-kafka-theo-muc-tieu]
related: [kafka-producer-no-message-loss-config, why-kafka-is-fast, kafka-partition-count-sizing]
quiz:
  question: "Topic RF=3, `min.insync.replicas=2`, producer `acks=all`. Hai follower rớt khỏi ISR, chỉ còn leader. Lệnh ghi mới thế nào?"
  options:
    - "Thành công, leader ghi trước rồi replica bắt kịp sau"
    - "Bị từ chối với lỗi `NotEnoughReplicas`"
    - "Thành công nhưng consumer không bao giờ đọc được"
    - "Kafka tự bật unclean election để có thêm replica"
  answer: 1
  why: "Với `acks=all`, leader chỉ nhận ghi khi ISR còn ít nhất `min.insync.replicas` bản; chỉ còn 1 nên producer nhận `NotEnoughReplicas`. Đó là đánh đổi sẵn sàng lấy độ bền."
  wrong:
    - "Đó là hành vi của `acks=1`. Với `acks=all`, leader đòi ISR có đủ `min.insync.replicas` bản rồi mới nhận ghi."
    - "Lệnh ghi bị từ chối ngay từ đầu, nên không có record nào được ghi rồi treo ở đó."
    - "Unclean election là cấu hình chọn leader ngoài ISR khi leader chết. Nó không tự bật và không tạo thêm replica."
---

## Trả lời ngắn

ISR là các replica theo kịp leader. High watermark là offset mà mọi replica trong ISR đã có. Kafka bền nhờ nhiều broker cùng giữ dữ liệu, nên không cần fsync từng message.

```mermaid
flowchart TB
  P["Producer acks=all"] -->|"ghi offset 42"| L
  subgraph B["Partition orders-0, RF=3"]
    L["Broker 1 leader: tới 42"]
    F1["Broker 2 ISR: tới 42"]
    F2["Broker 3 ISR: tới 40"]
  end
  L -->|"chép"| F1
  L -->|"chép"| F2
  B -->|"HW = 40"| C["Consumer chỉ đọc tới 40"]
  L -.->|"ack khi cả ISR có 42"| P
```

**3 ý phải nói:**

1. Consumer chỉ đọc tới high watermark.
2. `acks=all`, RF=3, `min.insync.replicas=2`.
3. Unclean election có thể mất dữ liệu.

## 1. High watermark chờ replica chậm nhất trong ISR

Leader và broker 2 đã ghi tới offset 42, còn broker 3 mới chép tới 40. High watermark đứng ở 40, nên consumer chưa thấy 41 và 42, producer dùng `acks=all` cũng chưa nhận ACK.

Nếu broker 3 không theo kịp quá `replica.lag.time.max.ms` (30 giây), nó bị loại khỏi ISR. Hai broker còn lại đều có 42, high watermark tiến lên. Leader chết thì leader mới từ ISR vẫn có mọi thứ consumer đã đọc.

## 2. ACK dựa vào bản sao trên nhiều broker

Mỗi broker ghi message vào page cache, hệ điều hành đẩy xuống đĩa sau. Một máy mất điện thì broker khác vẫn còn bản sao. Mọi replica mất điện cùng lúc thì vẫn mất dữ liệu, nên đặt chúng ở các rack khác nhau bằng `broker.rack`.

## 3. `min.insync.replicas` từ chối ghi khi thiếu bản sao

Với RF=3 và `min.insync.replicas=2`, mất một broker vẫn ghi được. Khi ISR chỉ còn leader, producer dùng `acks=all` nhận lỗi `NotEnoughReplicas`. Kafka chọn ngừng ghi thay vì ACK một message chỉ có một bản.

## 4. Unclean leader election làm mất message đã ACK

Bật `unclean.leader.election.enable` thì replica ngoài ISR được làm leader khi ISR không còn ai. Partition chạy lại sớm hơn, nhưng message nó chưa kịp chép sẽ mất. Dữ liệu đơn hàng hay thanh toán nên để tắt.

## Câu hỏi nối tiếp

- **Theo dõi metric nào?** `UnderReplicatedPartitions` và `UnderMinIsrPartitionCount`.
- **Vì sao replica bị loại khỏi ISR?** Đĩa chậm, GC pause dài hoặc mạng chập chờn.
- **Bẫy:** RF=3 không có nghĩa mất hai broker vẫn ghi được. Với cấu hình trên, mất broker thứ hai là lệnh ghi bị từ chối.
