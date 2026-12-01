---
title: "Message broker là gì, giải quyết vấn đề gì và phải trả giá gì khi thêm vào hệ thống?"
level: junior
access: free
order: 110
subtopic: messaging-basics
tags: [message-broker, async, architecture]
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
  why: "Broker dàn tải: lưu tạm phần vượt để consumer xử lý theo sức mình, đổi lại kết quả đến trễ (nhất quán cuối cùng). Nó không làm service nhanh hơn, cũng không tự từ chối đơn."
---

## Trả lời ngắn

**Message broker** đứng giữa, **nhận, lưu rồi giao** message từ producer tới consumer: **tách rời service**, **dàn tải đột biến**, xử lý **bất đồng bộ** và **fan-out**. Cái giá: thêm một hệ thống phân tán phải vận hành, **nhất quán cuối cùng**, message trùng hoặc lệch thứ tự.

```mermaid
flowchart TD
  O["order-service"] -->|"OrderPlaced"| B["Broker lưu message"]
  B --> I["inventory"]
  B --> P["payment"]
  B -->|"đang chết thì gửi bù"| E["email-service"]
```

**3 ý phải nói:**

1. Tách rời **theo thời gian** (bên nhận chết vẫn nhận đơn) và **theo người nhận** (fan-out không cần biết ai nghe).
2. **Dàn tải**: 10K đơn/giây lúc flash sale được xếp hàng, consumer xử lý đều 2K/giây thay vì sập.
3. Trả giá: **vận hành, eventual consistency, trùng, thứ tự, dual write**; lưu lượng nhỏ thì **bảng job trong DB**, cần kết quả ngay thì **gọi đồng bộ**.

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

## Câu hỏi nối tiếp

- **Trả lời sao cho thuyết phục?** Luôn kèm ví dụ nghiệp vụ (đặt hàng, gửi thông báo), và nêu chi phí trước lợi ích: cho thấy bạn đã vận hành thật.
- **Bẫy:** "Thêm broker là hệ thống tự chịu lỗi." Nó chỉ chuyển lỗi sang dạng khác: trùng, trễ, lệch.
