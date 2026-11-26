---
title: "Eager, cooperative rebalance và KIP-848 khác nhau thế nào, và làm sao rolling deploy 50 pod mà lag không tăng vọt?"
level: senior
access: pro
order: 210
tags: [kafka, rebalance, kip-848]
posts: [kafka-consumer-group-rebalance-va-liveness, cau-hinh-kafka-theo-muc-tieu]
related: [kafka-consumer-group-basics, kafka-consumer-liveness-max-poll, kafka-offset-commit-strategies]
---

## Trả lời ngắn

Eager: mọi consumer nhả toàn bộ partition rồi chờ phân công lại, cả group dừng. Cooperative (incremental): chỉ partition cần di chuyển bị thu hồi, qua hai vòng rebalance, các consumer khác vẫn xử lý. KIP-848 (giao thức `consumer`, GA ở Kafka 4.0) chuyển việc phân công từ client leader về group coordinator trên broker, rebalance diễn ra từng bước theo từng thành viên, không còn rào chắn đồng bộ toàn group. Rolling deploy mượt cần cooperative hoặc KIP-848, static membership và tắt máy có trật tự.

## Giải thích sâu

| | Eager | Cooperative | KIP-848 |
|---|---|---|---|
| Ai phân công | Consumer leader (client) | Consumer leader | Broker coordinator |
| Thu hồi | Tất cả | Chỉ phần di chuyển | Chỉ phần di chuyển |
| Dừng toàn group | Có | Không | Không |
| Cấu hình | `RangeAssignor` | `CooperativeStickyAssignor` | `group.protocol=consumer` |

Với KIP-848, consumer gửi heartbeat chứa trạng thái mong muốn; coordinator tính assignment mục tiêu và đẩy dần cho từng thành viên. Một consumer chậm không còn chặn cả group, và assignor chạy phía server (`uniform`, `range`).

### Rolling deploy 50 pod

- Static membership: đặt `group.instance.id` = tên pod (StatefulSet) và `session.timeout.ms` lớn hơn thời gian restart một pod (ví dụ 60–120 giây). Pod khởi động lại với cùng id nhận lại đúng partition, không có rebalance.
- Cooperative/KIP-848 để mỗi thay đổi chỉ di chuyển ít partition.
- Graceful shutdown: xử lý xong batch đang chạy, commit trong `onPartitionsRevoked`, đóng consumer (với dynamic membership gửi LeaveGroup).
- Deploy từ từ (`maxUnavailable` nhỏ), chờ pod mới sẵn sàng và bắt kịp lag rồi mới sang pod kế.
- Theo dõi rebalance rate và lag theo thời gian trong lúc deploy.

## Mẹo trả lời / Câu hỏi nối tiếp

- Đánh đổi của static membership: pod chết thật thì partition của nó đứng yên cho tới hết `session.timeout.ms`.
- Hỏi tiếp: đổi từ eager sang cooperative trên group đang chạy? Cần hai lần rolling bounce (thêm cả hai assignor, rồi bỏ cái cũ).
- Ý Senior: nêu KIP-848 cho thấy bạn theo kịp Kafka 4.x, nhưng kiểm tra client và broker cùng hỗ trợ.
- **Hiểu lầm thường gặp:** cooperative rebalance không có pause nào. Partition bị di chuyển vẫn tạm dừng trong lúc chuyển chủ.
