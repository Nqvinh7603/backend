---
title: "Eager, cooperative rebalance và KIP-848 khác nhau thế nào, và làm sao rolling deploy 50 pod mà lag không tăng vọt?"
level: senior
access: max
order: 470
subtopic: consumer
tier: extended
tags: [kafka, rebalance, kip-848]
posts: [kafka-consumer-group-rebalance-va-liveness, cau-hinh-kafka-theo-muc-tieu]
related: [kafka-consumer-group-basics, kafka-consumer-liveness-max-poll, kafka-offset-commit-strategies]
quiz:
  question: "Rolling deploy 10 consumer pod, dùng giao thức eager và không bật static membership. Mỗi lần một pod restart gây gì cho group?"
  options:
    - "Chỉ partition của pod đó bị dời, các pod khác chạy tiếp"
    - "Mọi consumer nhả hết partition, cả group dừng mỗi lần rebalance"
    - "Không có rebalance vì pod quay lại với cùng tên"
    - "Partition của pod đứng yên tới hết `session.timeout.ms`"
  answer: 1
  why: "Eager bắt mọi consumer nhả hết partition rồi chia lại, nên mỗi lần restart cả group dừng. Cooperative và KIP-848 chỉ dời phần cần; giữ chỗ khi restart là việc của static membership."
  wrong:
    - "Đó là cách cooperative làm. Eager thu hồi toàn bộ partition của mọi consumer rồi mới chia lại."
    - "Tên pod không có ý nghĩa gì với Kafka. Thiếu `group.instance.id` thì pod quay lại là một member mới, vẫn rebalance."
    - "Giữ chỗ chờ pod quay lại là việc của static membership. Không có nó, pod tắt là rời group và rebalance chạy ngay."
---

## Trả lời ngắn

Eager bắt mọi consumer nhả hết partition nên cả group dừng. Cooperative và KIP-848 (GA ở Kafka 4.0) chỉ dời partition cần dời. Rolling deploy mượt cần thêm static membership.

```mermaid
flowchart TD
  R["Một pod restart"] --> E{"Giao thức?"}
  E -->|"eager"| A["Mọi consumer nhả hết, cả group dừng"]
  E -->|"cooperative, KIP-848"| B["Chỉ partition của pod đó bị dời"]
  R -->|"static membership"| S["Giữ chỗ tới hết session.timeout.ms"]
```

**3 ý phải nói:**

1. Eager dừng cả group.
2. Cooperative chỉ dời phần cần.
3. Static membership giữ chỗ khi restart.

## 1. Eager dừng cả group, cooperative giữ phần không đổi

Pod đầu tiên trong 50 pod tắt để lên bản mới. Với eager, 49 pod còn lại cũng phải nhả hết partition rồi chờ chia lại. Pod mới vào thì cả group dừng thêm lần nữa, và cứ thế với từng pod.

Cooperative để các pod khác chạy tiếp, chỉ partition của pod vừa tắt phải tìm chủ mới. KIP-848 cũng dời từng phần, nhưng broker tính phân công thay cho một consumer. Nên chọn KIP-848 nếu broker và client đều hỗ trợ, còn lại dùng `CooperativeStickyAssignor`.

## 2. Static membership cho rolling deploy 50 pod

1. Đặt `group.instance.id` riêng và cố định cho mỗi pod, chẳng hạn lấy tên pod của StatefulSet.
2. Khi nhận `SIGTERM`, xử lý nốt batch, commit rồi đóng consumer.
3. Thay từng ít pod một, theo dõi lag và số lần rebalance.

Pod quay lại với cùng id trước khi hết `session.timeout.ms` thì nhận lại partition cũ, các pod khác không bị ảnh hưởng.

## 3. `session.timeout.ms` quyết định partition chờ bao lâu

Trong lúc giữ chỗ, không ai đọc partition của pod đang tắt. Pod chết thật thì lag ở đó tăng tới khi hết timeout. Nên đặt timeout dài hơn thời gian restart một chút. Với KIP-848, ngưỡng này cấu hình ở broker (`group.consumer.session.timeout.ms`).

## Câu hỏi nối tiếp

- **Đổi eager sang cooperative trên group đang chạy thế nào?** Rolling hai lần: lần đầu khai cả hai assignor, lần sau bỏ cái cũ.
- **Bật KIP-848 cần gì?** Broker 4.0 trở lên, client đặt `group.protocol=consumer`.
- **Bẫy:** Cooperative vẫn có lúc dừng. Partition bị dời không ai đọc cho tới khi có chủ mới, nên restart liên tục vẫn làm lag tăng.
