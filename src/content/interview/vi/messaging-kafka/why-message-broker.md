---
title: "Message broker là gì, giải quyết vấn đề gì và phải trả giá gì khi thêm vào hệ thống?"
level: junior
access: free
order: 110
subtopic: messaging-basics
tags: [message-broker, async, architecture, rabbitmq]
posts: [message-broker-va-cach-chon]
related: [queue-vs-pubsub-push-pull, kafka-vs-rabbitmq-choosing-broker, messaging-delivery-semantics]
quiz:
  question: "Flash sale có 10.000 đơn/giây, service xử lý đơn chỉ chịu 2.000/giây. Đặt message broker ở giữa giúp gì?"
  options:
    - "Tăng tốc service xử lý lên 10.000 đơn/giây"
    - "Xếp hàng đơn, consumer xử lý đều 2.000/giây thay vì sập"
    - "Gộp 5 đơn thành 1 để giảm tải cho service"
    - "Từ chối 8.000 đơn vượt ngưỡng ngay tại broker"
  answer: 1
  why: "Broker dàn tải: lưu tạm phần vượt để consumer xử lý theo sức mình, đổi lại kết quả đến trễ (eventual consistency). Nó không làm service nhanh hơn, cũng không tự từ chối đơn."
  wrong:
    - "Broker không làm service nhanh hơn. Service vẫn xử lý 2.000 đơn mỗi giây, phần còn lại nằm chờ trong hàng."
    - "Broker giao nguyên từng message, không gộp nội dung nhiều đơn thành một."
    - "Broker lưu tạm phần vượt để xử lý sau, không từ chối. Chặn bớt request là việc của rate limiter."
---

## Trả lời ngắn

**Message broker** đứng giữa, **nhận, lưu rồi giao** message: **tách rời service**, **dàn tải đột biến**, phát cho nhiều bên. Cái giá: thêm hệ thống phải vận hành, dữ liệu **trễ**.

```mermaid
flowchart TB
  P["Order API: 10.000 đơn/giây"] -->|"publish, không chờ"| Q
  subgraph B["Broker"]
    Q["orders: đệm 50.000 message"]
  end
  Q -->|"kéo đều 2.000/giây"| C1["Payment service"]
  Q -->|"bản riêng"| C2["Notification service"]
  C1 -.->|"ack sau khi xử lý"| Q
```

**3 ý phải nói:**

1. Tách rời về thời gian và người nhận.
2. Dàn tải thay vì sập.
3. Trả giá: trùng, trễ, vận hành.

## 1. Broker mang lại gì?

Giống quầy nhận đơn ở tiệm giặt: khách gửi đồ rồi về, tiệm giặt dần theo sức máy. Đông khách thì đơn xếp hàng chứ máy không cháy.

- **Tách rời theo thời gian**: service xử lý chết vẫn nhận được đơn.
- **Tách rời người nhận**: thêm service nghe mà producer không đổi.
- **Dàn tải**: 10.000 đơn/giây được xếp hàng, consumer xử lý đều 2.000/giây. Broker không làm service nhanh hơn, cũng không tự từ chối đơn.

## 2. Phải trả giá gì?

- Thêm một hệ thống phân tán phải vận hành, giám sát.
- Kết quả đến **trễ** (eventual consistency).
- Message có thể **trùng** hoặc **lệch thứ tự**; ghi DB và gửi message có thể lệch nhau (cần outbox).

## 3. Khi nào không cần broker?

- Lưu lượng nhỏ: một **bảng job trong DB** là đủ.
- Bên gọi cần kết quả ngay: **gọi đồng bộ**.

## Câu hỏi nối tiếp

- **Trả lời sao cho thuyết phục?** Kèm ví dụ nghiệp vụ, và nêu cái giá trước lợi ích.
- **Broker nào?** Cần đọc lại và lượng lớn thì Kafka; cần routing, task queue thì RabbitMQ.
- **Bẫy:** "Thêm broker là hệ thống tự chịu lỗi." Nó chỉ chuyển lỗi sang dạng khác: trùng, trễ, lệch.
