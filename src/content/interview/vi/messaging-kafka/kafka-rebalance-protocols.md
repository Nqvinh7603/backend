---
title: "Eager, cooperative rebalance và KIP-848 khác nhau thế nào, và làm sao rolling deploy 50 pod mà lag không tăng vọt?"
level: senior
access: pro
order: 450
subtopic: consumer
tags: [kafka, rebalance, kip-848]
posts: [kafka-consumer-group-rebalance-va-liveness, cau-hinh-kafka-theo-muc-tieu]
related: [kafka-consumer-group-basics, kafka-consumer-liveness-max-poll, kafka-offset-commit-strategies]
---

## Trả lời ngắn

**Eager**: mọi consumer **nhả toàn bộ partition** rồi chờ phân công lại, **cả group dừng**. **Cooperative** (incremental): chỉ partition **cần di chuyển** bị thu hồi, qua hai vòng rebalance, consumer khác vẫn xử lý. **KIP-848** (giao thức `consumer`, GA ở Kafka 4.0) chuyển việc phân công từ client leader về **group coordinator trên broker**, rebalance diễn ra từng bước theo từng thành viên. Rolling deploy mượt cần cooperative hoặc KIP-848, **static membership** và **tắt máy có trật tự**.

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

## Tóm tắt

- Eager dừng cả group; cooperative và KIP-848 chỉ dời phần cần.
- KIP-848: broker phân công, GA ở Kafka 4.0.
- Static membership tránh rebalance khi restart.
- Graceful shutdown: commit trong `onPartitionsRevoked`.
- Deploy từ từ, theo dõi lag.

## Câu hỏi nối tiếp

- **Đổi eager sang cooperative trên group đang chạy?** Hai lần rolling bounce: thêm cả hai assignor, rồi bỏ cái cũ.
- **Dùng KIP-848 cần kiểm gì?** Client và broker cùng hỗ trợ giao thức mới.
- **Bẫy:** "Cooperative rebalance không có pause nào." Partition bị di chuyển vẫn tạm dừng trong lúc chuyển chủ.
