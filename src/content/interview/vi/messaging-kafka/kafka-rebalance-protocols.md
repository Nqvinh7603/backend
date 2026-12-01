---
title: "Eager, cooperative rebalance và KIP-848 khác nhau thế nào, và làm sao rolling deploy 50 pod mà lag không tăng vọt?"
level: senior
access: pro
order: 450
subtopic: consumer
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
---

## Trả lời ngắn

**Eager** bắt mọi consumer **nhả hết partition**, cả group dừng; **cooperative** và **KIP-848** (GA ở Kafka 4.0, broker phân công) chỉ dời **partition cần di chuyển**. Rolling deploy mượt cần giao thức mới, **static membership** và **tắt máy có trật tự**.

```mermaid
flowchart TD
  D["Tắt một pod"] --> G["Xử lý xong batch"]
  G --> C["Commit offset, đóng consumer"]
  C --> R["Pod lên lại, cùng instance id"]
  R -->|"trước session.timeout.ms"| N["Nhận lại đúng partition"]
  N -->|"lag bắt kịp"| X["Sang pod kế tiếp"]
```

**3 ý phải nói:**

1. **Eager** dừng cả group; **cooperative** và **KIP-848** chỉ dời phần cần; KIP-848 để **broker phân công**, GA ở **Kafka 4.0**.
2. **Static membership** (`group.instance.id`) tránh rebalance khi restart; đổi lại pod chết thật thì partition **đứng yên tới hết `session.timeout.ms`**.
3. **Graceful shutdown**, deploy từng ít pod (`maxUnavailable` nhỏ), **theo dõi lag và rebalance rate**.

## 1. Ba giao thức khác nhau thế nào?

| Tiêu chí | Eager | Cooperative | KIP-848 |
|---|---|---|---|
| Ai phân công | Consumer leader (client) | Consumer leader | Broker coordinator |
| Thu hồi | Tất cả | Chỉ phần di chuyển | Chỉ phần di chuyển |
| Dừng toàn group | Có | Không | Không |
| Cấu hình | `RangeAssignor` | `CooperativeStickyAssignor` | `group.protocol=consumer` |

Với KIP-848, consumer gửi heartbeat chứa trạng thái mong muốn; coordinator tính assignment mục tiêu và **đẩy dần cho từng thành viên**. Một consumer chậm **không còn chặn cả group**; assignor chạy phía server (`uniform`, `range`).

## 2. Rolling deploy 50 pod cho mượt thế nào?

1. **Static membership**: `group.instance.id` = tên pod (StatefulSet), `session.timeout.ms` lớn hơn thời gian restart một pod (ví dụ 60–120 giây). Pod lên lại với cùng id **nhận lại đúng partition**, không rebalance.
2. **Cooperative/KIP-848**: mỗi thay đổi chỉ dời ít partition.
3. **Graceful shutdown**: xử lý xong batch, commit trong `onPartitionsRevoked`, đóng consumer (dynamic membership thì gửi LeaveGroup).
4. **Deploy từ từ** (`maxUnavailable` nhỏ), chờ pod mới sẵn sàng và bắt kịp lag rồi mới sang pod kế.
5. **Theo dõi** rebalance rate và lag theo thời gian trong lúc deploy.

## 3. Static membership đánh đổi gì?

Pod **chết thật** thì partition của nó **đứng yên** tới hết `session.timeout.ms`.

## Câu hỏi nối tiếp

- **Đổi eager sang cooperative trên group đang chạy?** Hai lần rolling bounce: thêm cả hai assignor, rồi bỏ cái cũ.
- **Dùng KIP-848 cần kiểm gì?** Client và broker cùng hỗ trợ giao thức mới.
- **Bẫy:** "Cooperative rebalance không có pause nào." Partition bị di chuyển vẫn tạm dừng trong lúc chuyển chủ.
