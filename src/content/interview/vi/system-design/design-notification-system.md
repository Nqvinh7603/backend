---
title: "Thiết kế hệ thống thông báo cho 16 triệu tin mỗi ngày qua push, SMS và email?"
level: senior
access: pro
order: 230
tags: [classic-design, notification, queue, idempotency]
posts: [thiet-ke-he-thong-thong-bao]
related: [overload-protection-traffic-spike, resolve-kafka-vs-rabbitmq-disagreement]
---

## Trả lời ngắn

Service nghiệp vụ không gọi thẳng nhà cung cấp (SendGrid, APNs, SMS gateway) mà gọi Notification API stateless; API chống trùng, kiểm tra tuỳ chọn người dùng, giới hạn tần suất, giờ yên lặng, ghi log `PENDING` rồi đẩy vào hàng đợi riêng theo kênh và mức ưu tiên. Worker theo kênh gửi dưới quota nhà cung cấp, retry lỗi tạm thời có backoff, hết lượt thì vào DLQ, webhook cập nhật trạng thái. At-least-once kèm idempotency key để người dùng không nhận hai lần.

## Giải thích sâu

**Ước lượng:** 16 triệu/ngày ≈ 185 tin/s trung bình, đỉnh ~2.800 tin/s khi chạy chiến dịch; log ~1,5 KB/tin ≈ 24 GB/ngày.

**Luồng:** `order-service` → outbox → Notification API → Kafka topic `otp`, `transactional`, `marketing` × kênh → worker → nhà cung cấp → webhook delivered/bounced.

**Vì sao không gọi thẳng nhà cung cấp:** nhà cung cấp chậm hoặc chết sẽ làm chậm hay hỏng luồng đặt hàng; logic retry, template, tuỳ chọn, giới hạn bị lặp ở mọi service.

**Retry hay không:**

| Lỗi | Xử lý |
|---|---|
| Timeout, 5xx, 429 | Retry có backoff + jitter, tôn trọng `Retry-After` |
| 400 sai định dạng, token thiết bị hết hạn, số bị chặn | Không retry; đánh dấu thất bại, gỡ token |
| Hết lượt retry | DLQ, alert |

**Không gửi OTP hai lần:** idempotency key từ nghiệp vụ (`otp:{request_id}`), `SET NX` trước khi gửi; OTP có TTL, tin quá hạn trong hàng đợi thì bỏ.

**Giới hạn 3 tin khuyến mãi/ngày, không gửi sau 22 giờ:** counter `INCR` theo `user:ngày` trong Redis kiểm tra trước khi đẩy; quiet hours theo múi giờ người dùng, tin ngoài giờ thì hoãn (delayed queue) thay vì bỏ. Chỉ áp cho marketing, không áp cho OTP.

**Nhà cung cấp SMS chết:** circuit breaker mở, routing có trọng số chuyển sang nhà dự phòng, đổi được lúc chạy. **Chiến dịch gửi nhầm:** nút dừng khẩn theo `campaign_id` để worker bỏ tin còn lại trong hàng đợi, rồi gửi đính chính cho những người đã nhận.

## Mẹo trả lời / Câu hỏi nối tiếp

- Ý ghi điểm: cô lập theo kênh và ưu tiên; OTP không bao giờ xếp sau 5 triệu tin khuyến mãi.
- Nối tiếp: "Worker là gì?" — consumer stateless đọc hàng đợi, scale theo lag.
- Metric: lag theo topic, thời gian nhận-tới-gửi, tỉ lệ lỗi theo mã và nhà cung cấp.
- **Hiểu lầm thường gặp:** exactly-once với nhà cung cấp bên ngoài. Không có; chỉ có at-least-once cộng dedup.
