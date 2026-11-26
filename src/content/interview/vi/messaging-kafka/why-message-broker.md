---
title: "Message broker là gì, giải quyết vấn đề gì và phải trả giá gì khi thêm vào hệ thống?"
level: junior
access: free
order: 10
tags: [message-broker, async, architecture]
posts: [message-broker-va-cach-chon]
related: [queue-vs-pubsub-push-pull, kafka-vs-rabbitmq-choosing-broker, messaging-delivery-semantics]
---

## Trả lời ngắn

Message broker là thành phần trung gian nhận message từ producer, lưu tạm hoặc lâu dài, rồi giao cho consumer. Nó giúp tách rời các service (không cần biết nhau, không cần cùng sống), hấp thụ tải đột biến, xử lý bất đồng bộ và fan-out một sự kiện cho nhiều bên. Cái giá là thêm một hệ thống phân tán phải vận hành, nhất quán cuối cùng, message trùng/lệch thứ tự và debug khó hơn.

## Giải thích sâu

### Lợi ích chính

- Decoupling theo thời gian: order-service vẫn nhận đơn khi email-service đang chết; email gửi bù khi nó sống lại.
- Load leveling: 10K đơn/giây lúc flash sale được xếp hàng, consumer xử lý đều 2K/giây thay vì sập.
- Fan-out: sự kiện `OrderPlaced` đi tới inventory, payment, analytics mà producer không cần biết có bao nhiêu bên nghe.
- Giảm latency phía người dùng: trả lời ngay, phần việc chậm xử lý nền.

### Cái giá phải trả

| Chi phí | Hệ quả thực tế |
|---|---|
| Vận hành | Cụm broker cần giám sát, nâng cấp, dung lượng đĩa, bảo mật |
| Nhất quán cuối cùng | Người dùng có thể thấy trạng thái cũ vài giây |
| At-least-once | Consumer phải idempotent |
| Thứ tự | Chỉ đảm bảo trong partition/queue |
| Dual write | Ghi DB và publish không atomic, cần outbox |
| Quan sát | Cần trace xuyên async, theo dõi lag, DLQ |

Nếu chỉ cần một vài job nền với lưu lượng thấp, bảng job trong DB (`SELECT ... FOR UPDATE SKIP LOCKED`) có thể đủ và nằm chung transaction với dữ liệu nghiệp vụ.

## Mẹo trả lời / Câu hỏi nối tiếp

- Luôn kèm ví dụ nghiệp vụ cụ thể (đặt hàng, gửi thông báo) thay vì định nghĩa suông.
- Hỏi tiếp: khi nào không nên dùng broker? Khi caller cần kết quả ngay để trả lời người dùng, hãy gọi đồng bộ.
- Ý Senior: nêu chi phí trước lợi ích cho thấy bạn đã vận hành nó thật.
- **Hiểu lầm thường gặp:** thêm broker là hệ thống tự "chịu lỗi". Nó chỉ chuyển lỗi sang dạng khác (trùng, trễ, lệch).
