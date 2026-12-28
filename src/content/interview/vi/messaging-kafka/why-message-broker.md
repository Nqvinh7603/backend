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

Broker nhận message, lưu rồi giao cho bên nhận. Hai bên không cần sống cùng lúc, tải tăng vọt thì xếp hàng. Đổi lại, phải vận hành thêm hệ thống và dữ liệu trễ.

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

## 1. Broker dàn tải khi lưu lượng tăng vọt

Flash sale mở 10 giây, Order API nhận 100.000 đơn. Nếu nó gọi thẳng payment service, bên kia quá tải và khách thấy lỗi timeout.

Có broker ở giữa, Order API chỉ publish rồi báo khách "đã nhận đơn". Payment service vẫn làm 2.000 đơn mỗi giây, nên hết 10 giây còn 80.000 đơn nằm chờ, cần thêm 40 giây mới xong. Broker không làm service nhanh hơn, cũng không tự từ chối đơn.

## 2. Broker giữ message khi consumer ngừng

Payment service ngừng thì đơn mới vẫn vào broker. Chạy lại, nó đọc tiếp phần đang chờ. Cần thêm notification service thì cho nó nhận một bản riêng, không phải sửa code bên gửi.

## 3. Chi phí khi thêm message broker

- Thêm một hệ thống phân tán phải vận hành và giám sát.
- Kết quả tới trễ (eventual consistency), nên giao diện cần trạng thái "đang xử lý".
- Message có thể trùng hoặc lệch thứ tự, consumer phải chịu được.
- Ghi DB xong mà gửi message hỏng thì hai bên lệch nhau, cần outbox.

Lưu lượng nhỏ thì bảng job trong DB là đủ. Bên gọi cần kết quả ngay thì gọi đồng bộ.

## Câu hỏi nối tiếp

- **Trả lời sao cho thuyết phục?** Lấy một ví dụ nghiệp vụ, nói cái giá trước rồi mới tới lợi ích.
- **Chọn broker nào?** Cần đọc lại và lượng lớn thì Kafka; cần routing, task queue thì RabbitMQ.
- **Bẫy:** Coi thêm broker là hệ thống tự chịu lỗi. Lỗi chỉ đổi dạng thành trùng, trễ, lệch, và consumer chưa sẵn sàng thì có thể trừ tiền khách hai lần.
