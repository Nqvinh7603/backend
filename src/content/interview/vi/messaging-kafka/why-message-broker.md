---
title: "Message broker là gì, giải quyết vấn đề gì và phải trả giá gì khi thêm vào hệ thống?"
level: junior
access: free
order: 110
subtopic: messaging-basics
tags: [message-broker, async, architecture]
posts: [message-broker-va-cach-chon]
related: [queue-vs-pubsub-push-pull, kafka-vs-rabbitmq-choosing-broker, messaging-delivery-semantics]
---

## Trả lời ngắn

**Message broker** là thành phần trung gian **nhận message từ producer, lưu lại, rồi giao cho consumer**. Nó giúp **tách rời các service** (không cần biết nhau, không cần cùng sống), **hấp thụ tải đột biến**, xử lý **bất đồng bộ** và **fan-out** một sự kiện cho nhiều bên. Cái giá: thêm một hệ thống phân tán phải vận hành, nhất quán cuối cùng, message trùng/lệch thứ tự, và debug khó hơn.

## 1. Broker mang lại gì?

- **Tách rời theo thời gian**: order-service vẫn nhận đơn khi email-service đang chết; email gửi bù khi nó sống lại.
- **Dàn tải** (load leveling): 10K đơn/giây lúc flash sale được xếp hàng, consumer xử lý đều 2K/giây thay vì sập.
- **Fan-out**: `OrderPlaced` tới inventory, payment, analytics mà producer không cần biết có bao nhiêu bên nghe.
- **Giảm latency phía người dùng**: trả lời ngay, việc chậm xử lý nền.

## 2. Phải trả giá gì?

| Chi phí | Hệ quả thực tế |
|---|---|
| Vận hành | Cụm broker cần giám sát, nâng cấp, dung lượng đĩa, bảo mật |
| Nhất quán cuối cùng | Người dùng có thể thấy trạng thái cũ vài giây |
| At-least-once | Consumer phải idempotent |
| Thứ tự | Chỉ đảm bảo trong partition/queue |
| Dual write | Ghi DB và publish không atomic, cần outbox |
| Quan sát | Cần trace xuyên async, theo dõi lag, DLQ |

## 3. Khi nào không cần broker?

- **Vài job nền, lưu lượng thấp**: bảng job trong DB (`SELECT ... FOR UPDATE SKIP LOCKED`) có thể đủ, và nằm chung transaction với dữ liệu nghiệp vụ.
- **Caller cần kết quả ngay** để trả lời người dùng: gọi đồng bộ.

## Tóm tắt

- Broker tách rời service theo thời gian và theo người nhận.
- Dàn tải lúc đột biến, fan-out sự kiện.
- Trả giá: vận hành, eventual consistency, trùng, thứ tự, dual write.
- Lưu lượng nhỏ: bảng job trong DB.
- Cần kết quả ngay: gọi đồng bộ.

## Câu hỏi nối tiếp

- **Trả lời sao cho thuyết phục?** Luôn kèm ví dụ nghiệp vụ (đặt hàng, gửi thông báo), và nêu chi phí trước lợi ích: cho thấy bạn đã vận hành thật.
- **Bẫy:** "Thêm broker là hệ thống tự chịu lỗi." Nó chỉ chuyển lỗi sang dạng khác: trùng, trễ, lệch.
