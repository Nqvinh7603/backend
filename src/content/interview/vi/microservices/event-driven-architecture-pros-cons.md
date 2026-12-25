---
title: "Event-driven architecture là gì, được và mất gì so với gọi API trực tiếp?"
level: mid
access: pro
order: 270
subtopic: communication
tags: [event-driven, kafka, eventual-consistency]
posts: [message-broker-va-cach-chon, microservices-ranh-gioi-service]
related: [sync-vs-async-service-communication, kafka-dual-write-outbox, idempotent-kafka-consumer]
quiz:
  question: "Cần thêm tính năng cộng điểm thưởng khi có đơn hàng mới. Trong event-driven architecture, service đặt hàng phải sửa gì?"
  options:
    - "Thêm lời gọi tới service điểm thưởng ngay sau khi lưu đơn"
    - "Không phải sửa: service điểm thưởng tự nghe event `OrderPlaced`"
    - "Phát thêm event `GiveRewardPoints` gửi đích danh service điểm thưởng"
    - "Chờ service điểm thưởng xác nhận rồi mới commit đơn hàng"
  answer: 1
  why: "Producer phát việc đã xảy ra và không biết consumer là ai, nên thêm tính năng chỉ là thêm consumer. Event dạng lệnh gửi đích danh một service là kéo coupling quay lại."
  wrong:
    - "Đó là gọi API trực tiếp: service đặt hàng phải biết service điểm thưởng và sửa code mỗi lần có tính năng mới."
    - "Event nêu việc đã xảy ra, không ra lệnh. Gửi đích danh thì producer lại biết consumer, coupling quay về."
    - "Chờ xác nhận là gọi đồng bộ: service điểm thưởng chết thì không đặt được hàng. Event-driven là để tránh điều đó."
---

## Trả lời ngắn

Trong **event-driven architecture**, service **phát event** về việc đã xảy ra (`OrderPlaced`), ai quan tâm thì tự nghe; **producer không biết consumer**. Được **coupling lỏng**; mất **nhất quán ngay**, event có thể **trùng, lệch thứ tự**.

```mermaid
flowchart TD
  O["Order service"] -->|"OrderPlaced qua outbox"| K["Kafka topic order-events"]
  K --> P["Payment"]
  K --> N["Notification"]
  K -->|"thêm sau, Order không đổi"| L["Loyalty"]
```

**3 ý phải nói:**

1. Thêm tính năng = thêm consumer.
2. Event có thể trùng, đến muộn.
3. Cần outbox, consumer idempotent.

## 1. Khác gọi API trực tiếp ở đâu?

Giống loa phát thanh của khu phố: người phát không cần biết ai nghe. Gọi API thì như gọi điện từng nhà.

| | Gọi API (REST, gRPC) | Event-driven |
|---|---|---|
| Producer biết bên nhận | có | không |
| Một bên nhận chết | cả luồng lỗi | event nằm chờ trong broker |
| Thêm bên nhận mới | sửa producer | thêm consumer |
| Kết quả | có ngay | đến sau vài ms tới vài giây |

Thêm cộng điểm thưởng: service điểm thưởng tự nghe `OrderPlaced`, service đặt hàng không sửa gì.

## 2. Phải trả giá gì?

- **Eventual consistency**: vừa đặt đơn có thể chưa thấy điểm thưởng.
- **At-least-once**: event có thể đến hai lần, nên consumer phải **idempotent**.
- **Thứ tự** chỉ đảm bảo trong một partition: key theo `orderId`.
- Ghi DB và publish lệch nhau: dùng **transactional outbox**.
- Debug khó: gắn `traceId` vào header message.

## 3. Khi nào không nên dùng?

- Hệ thống nhỏ, một đội: broker là thêm thứ phải vận hành.
- Bước cần nhất quán ngay (trừ số dư) hoặc người dùng phải đợi kết quả.

## Câu hỏi nối tiếp

- **Event sourcing có phải EDA?** Không: event sourcing là cách **lưu trạng thái**, EDA là cách service **giao tiếp**.
- **Event nên đặt tên thế nào?** Thì quá khứ (`OrderPlaced`), không phải lệnh gửi đích danh (`GiveRewardPoints`).
- **Bẫy:** "Event-driven nên không còn coupling." Coupling chuyển sang **schema của event**; đổi tên một field vẫn làm vỡ consumer.
