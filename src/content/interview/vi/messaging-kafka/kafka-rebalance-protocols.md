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

**Eager** bắt mọi consumer **nhả hết partition**, cả group dừng. **Cooperative** và **KIP-848** (GA ở Kafka 4.0) chỉ dời **phần cần dời**. Rolling deploy mượt cần thêm **static membership** và tắt máy êm.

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

## 1. Ba giao thức khác nhau thế nào?

Giống đổi ca ở nhà máy: eager là cả xưởng dừng máy để xếp lại chỗ; cooperative là chỉ người rời đi bàn giao máy của mình.

| | Eager | Cooperative | KIP-848 |
|---|---|---|---|
| Dừng | cả group | chỉ phần dời | chỉ phần dời |
| Ai phân công | một consumer | một consumer | broker |

## 2. Rolling deploy 10 pod cho mượt thế nào?

- Dùng cooperative assignor hoặc KIP-848.
- **Static membership** (`group.instance.id`): pod quay lại với cùng tên thì **không rebalance**.
- **Graceful shutdown**: commit rồi rời group gọn gàng.
- Deploy từng ít pod một, theo dõi lag và số lần rebalance.

## 3. Static membership đánh đổi gì?

Pod chết thật thì partition của nó **đứng yên tới hết `session.timeout.ms`**, lag tăng trong khoảng đó. Đặt timeout vừa đủ thời gian restart.

## Câu hỏi nối tiếp

- **Đổi eager sang cooperative trên group đang chạy?** Hai lần rolling: thêm cả hai assignor, rồi bỏ cái cũ.
- **Dùng KIP-848 cần gì?** Client và broker cùng hỗ trợ giao thức mới.
- **Bẫy:** "Cooperative rebalance không có lúc dừng nào." Partition bị dời vẫn tạm dừng trong lúc chuyển chủ.
