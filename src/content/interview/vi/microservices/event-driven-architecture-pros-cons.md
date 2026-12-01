---
title: "Event-driven architecture là gì, được và mất gì so với gọi API trực tiếp?"
level: mid
access: free
order: 250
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
---

## Trả lời ngắn

Trong **event-driven architecture**, service **phát event** về việc đã xảy ra (`OrderPlaced`) lên broker, ai quan tâm thì tự nghe; **producer không biết consumer là ai**. Được **coupling lỏng** và dễ thêm tính năng; mất **nhất quán ngay**, event **trùng hoặc lệch thứ tự**, khó theo dấu.

```mermaid
flowchart TD
  O["Order service"] -->|"OrderPlaced qua outbox"| K["Kafka topic order-events"]
  K --> P["Payment"]
  K --> N["Notification"]
  K -->|"thêm sau, Order không đổi"| L["Loyalty"]
```

**3 ý phải nói:**

1. Producer **publish việc đã xảy ra** (thì quá khứ) và **không biết consumer**: coupling lỏng, thêm tính năng chỉ cần thêm consumer.
2. Giá phải trả: **eventual consistency**, event **trùng** (at-least-once), **lệch thứ tự** ngoài một partition, khó debug.
3. Bắt buộc đi kèm: **transactional outbox**, consumer **idempotent**, **key theo thực thể**, `traceId` trong header.

## 1. Khác gọi API trực tiếp ở đâu?

| | Request-driven (REST/gRPC) | Event-driven |
|---|---|---|
| Producer biết bên nhận | Có, gọi từng service | Không, chỉ publish |
| Một bên nhận chết | Cả luồng lỗi | Event nằm chờ trong broker |
| Thêm bên nhận mới | Sửa producer | Thêm consumer, producer giữ nguyên |
| Kết quả | Có ngay | Đến sau, vài ms tới vài giây |

## 2. Event mang bao nhiêu dữ liệu?

- **Event notification**: chỉ `orderId`; consumer gọi lại lấy chi tiết. Nhẹ, nhưng producer lại bị gọi đồng bộ.
- **Event-carried state transfer**: mang đủ dữ liệu consumer cần; consumer tự chủ hơn, event nặng hơn và phải quản schema.
- Event đặt tên **thì quá khứ**, **không đổi được** (immutable), có **version**.

## 3. Phải trả giá gì?

- **Eventual consistency**: màn hình vừa đặt đơn có thể chưa thấy điểm thưởng.
- **At-least-once**: event có thể đến hai lần → consumer **idempotent**.
- **Thứ tự**: chỉ đảm bảo trong một partition → chọn key đúng (`orderId`).
- **Ghi DB và publish lệch nhau** → **transactional outbox**.
- **Debug**: cần `traceId` trong header message.
- **Schema**: đổi field phải tương thích ngược, thường qua schema registry.

## 4. Khi nào không nên dùng?

- Hệ thống nhỏ, một đội: broker là thêm một thứ phải vận hành.
- Bước cần **nhất quán ngay** (trừ số dư) hoặc người dùng **phải đợi kết quả**.
- Đội chưa có observability cho luồng bất đồng bộ.

## Câu hỏi nối tiếp

- **Event sourcing có phải EDA?** Là chuyện khác: event sourcing lưu **trạng thái** dưới dạng chuỗi event; EDA là cách các service **giao tiếp**. Dùng được riêng lẻ.
- **Choreography hay orchestration?** Ít bước thì choreography (mỗi service tự nghe); quy trình dài nhiều nhánh bù trừ thì orchestrator cho dễ nhìn.
- **Bẫy:** "Event-driven nên không còn coupling." Coupling chuyển sang **schema của event**; đổi tên một field vẫn làm vỡ consumer.

::::deep[Ví dụ đặt hàng và việc thêm tính năng không đụng producer]
```text
Order ──OrderPlaced──▶ Kafka topic order-events
                         ├─▶ Payment      (group payment)
                         ├─▶ Notification (group notification)
                         ├─▶ Shipping     (group shipping)
                         └─▶ Loyalty      (group loyalty, thêm sau, Order không đổi)
```

Loyalty mới thêm có thể đọc lại từ offset cũ để tính điểm cho các đơn đã đặt trước đó, miễn retention còn giữ. Đây là lợi thế thật của log so với gọi API: tính năng mới được dựng trên lịch sử có sẵn.
::::
