---
title: "Thiết kế hệ thống thông báo cho 16 triệu tin mỗi ngày qua push, SMS và email?"
level: senior
access: pro
order: 570
subtopic: classic-designs
tags: [classic-design, notification, queue, idempotency]
posts: [thiet-ke-he-thong-thong-bao]
related: [overload-protection-traffic-spike, handling-technical-disagreement]
---

## Trả lời ngắn

Service nghiệp vụ **không gọi thẳng nhà cung cấp** (SendGrid, APNs, SMS gateway) mà gọi **Notification API** stateless: chống trùng, kiểm tuỳ chọn người dùng, giới hạn tần suất, giờ yên lặng, ghi log `PENDING`, đẩy vào **hàng đợi theo kênh và ưu tiên**. Worker gửi dưới quota, retry lỗi tạm thời, hết lượt vào **DLQ**. **At-least-once + idempotency key** để không ai nhận hai lần.

## 1. Ước lượng

| Đại lượng | Con số |
|---|---|
| Trung bình | 16 triệu/ngày ≈ 185 tin/s |
| Đỉnh chiến dịch | ~2.800 tin/s |
| Log | ~1,5 KB/tin ≈ 24 GB/ngày |

## 2. Luồng đi thế nào, và vì sao không gọi thẳng?

```text
order-service → outbox → Notification API → Kafka (otp | transactional | marketing) × kênh
  → worker → nhà cung cấp → webhook delivered/bounced
```

- Nhà cung cấp chậm/chết sẽ **kéo chậm hoặc làm hỏng luồng đặt hàng**.
- Logic retry, template, tuỳ chọn, giới hạn bị **lặp ở mọi service**.
- **OTP không bao giờ xếp sau 5 triệu tin khuyến mãi**: tách topic theo ưu tiên.

## 3. Lỗi nào retry, lỗi nào không?

| Lỗi | Xử lý |
|---|---|
| Timeout, 5xx, 429 | Retry có backoff + jitter, tôn trọng `Retry-After` |
| 400 sai định dạng, token hết hạn, số bị chặn | Không retry; đánh dấu thất bại, gỡ token |
| Hết lượt retry | DLQ, alert |

## 4. Không gửi OTP hai lần thế nào?

- Idempotency key từ nghiệp vụ: `otp:{request_id}`, **`SET NX`** trước khi gửi.
- OTP có TTL; tin quá hạn trong hàng đợi thì **bỏ**.

## 5. Giới hạn tần suất và giờ yên lặng?

- "3 tin khuyến mãi/ngày": `INCR` counter `user:ngày` trong Redis trước khi đẩy.
- "Không gửi sau 22 giờ": theo **múi giờ người dùng**, ngoài giờ thì **hoãn** (delayed queue), không bỏ.
- Chỉ áp cho marketing, **không áp cho OTP**.

## Tóm tắt

- Notification API đứng giữa nghiệp vụ và nhà cung cấp.
- Hàng đợi riêng theo kênh và ưu tiên.
- Retry lỗi tạm thời, không retry lỗi vĩnh viễn, DLQ khi hết lượt.
- At-least-once + idempotency key; giới hạn tần suất chỉ cho marketing.

## Câu hỏi nối tiếp

- **Worker là gì?** Consumer stateless đọc hàng đợi, scale theo lag.
- **Nhà cung cấp SMS chết?** Circuit breaker mở, routing có trọng số sang nhà dự phòng, đổi được lúc chạy.
- **Bẫy:** "Exactly-once với nhà cung cấp bên ngoài." Không có; chỉ có at-least-once cộng dedup.

::::deep[Chiến dịch gửi nhầm và metric cần theo dõi]
- **Gửi nhầm**: nút dừng khẩn theo `campaign_id`, worker bỏ tin còn lại của chiến dịch trong hàng đợi; sau đó gửi đính chính cho những người đã nhận.
- **Metric**: lag theo topic, thời gian từ nhận tới gửi, tỉ lệ lỗi theo mã và theo nhà cung cấp, số tin vào DLQ.
::::
