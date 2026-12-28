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
    - "Chờ xác nhận là gọi đồng bộ: service điểm thưởng ngừng chạy thì không đặt được hàng. Event-driven là để tránh điều đó."
---

## Trả lời ngắn

Service phát event về việc đã xảy ra (`OrderPlaced`), ai quan tâm thì tự nghe. Thêm tính năng ít đụng code cũ, đổi lại dữ liệu khớp chậm, event có thể trùng, lệch thứ tự.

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

## 1. Thêm consumer, không sửa service đặt hàng

Theo kiểu gọi API, `placeOrder()` lưu đơn, gọi thanh toán rồi gọi thông báo. Muốn cộng điểm thưởng thì đội đặt hàng phải thêm lời gọi thứ ba, và service điểm chết là đặt hàng dễ lỗi theo.

Theo kiểu event, `placeOrder()` lưu đơn rồi phát `OrderPlaced`. Service điểm thưởng tự đăng ký nghe, đội đặt hàng không sửa gì. Nó chết một lúc thì event vẫn nằm chờ trong Kafka.

## 2. Event tới trễ, trùng, lệch thứ tự

Event tới sau vài mili giây tới vài giây, màn hình phải chịu được lúc điểm chưa hiện. Còn phải tự lo:

- Event có thể tới hai lần, consumer phải idempotent, nếu không khách được cộng điểm đôi.
- Thứ tự chỉ giữ trong một partition, nên đặt key là `orderId`.
- App chết sau khi lưu đơn mà chưa kịp phát thì mất event. Transactional outbox ghi cả hai trong một transaction.
- Lần theo lỗi qua nhiều service cần `traceId` trong header message.

## 3. Khi nào gọi API trực tiếp

Trừ số dư cần kết quả ngay, hoặc người dùng đang đợi câu trả lời, thì gọi API đơn giản hơn. Hệ thống nhỏ, một đội, cũng chưa cần broker.

## Câu hỏi nối tiếp

- **Event sourcing có phải là event-driven không?** Không. Event sourcing là cách lưu trạng thái, event-driven là cách service nói chuyện.
- **Đặt tên event thế nào?** Dùng thì quá khứ, như `OrderPlaced`. `GiveRewardPoints` là ra lệnh cho một service, bên phát lại phải biết bên nhận.
- **Bẫy:** Tưởng dùng event là hết phụ thuộc, rồi đổi tên một field trong `OrderPlaced` và làm vỡ mọi consumer đang đọc nó.
