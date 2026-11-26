---
title: "Traffic sắp tăng gấp 10 lần đợt sale, bạn chuẩn bị và chống quá tải thế nào?"
level: senior
access: pro
order: 140
tags: [scalability, resilience, load-shedding]
posts: [nguyen-tac-scalability-performance-availability, giai-quyet-van-de-va-trade-off]
related: [availability-99-5-to-99-95, slow-service-optimization-order, scale-up-vs-scale-out]
---

## Trả lời ngắn

Trước sự kiện: ước lượng đỉnh theo từng luồng, load test ở 10–15 lần để tìm nút thắt, scale trước (không chờ autoscaling), warm cache và chuẩn bị kế hoạch degrade. Trong sự kiện: bảo vệ hệ thống bằng rate limit, queue để san tải, load shedding ưu tiên luồng quan trọng (thanh toán) và tắt tính năng phụ bằng feature flag. Mục tiêu là chậm đi hoặc từ chối một phần, chứ không sập toàn bộ.

## Giải thích sâu

**Chuẩn bị:**

- Xác định luồng: xem sản phẩm (đọc, cache được), giỏ hàng, đặt hàng, thanh toán (ghi, không được sai).
- Load test với dữ liệu thật, tìm nút thắt đầu tiên: thường là database, connection pool hoặc dependency bên thứ ba (cổng thanh toán có quota).
- Pre-scale instance và database, tăng partition/consumer, CDN cho ảnh và trang tĩnh, đóng băng deploy.

**Bảo vệ khi quá tải:**

| Kỹ thuật | Tác dụng |
|---|---|
| Rate limit (token bucket theo user/IP) | Chặn bot và người bấm liên tục |
| Waiting room / queue | San demand đột biến thành tốc độ xử lý ổn định |
| Load shedding | Trả 429/503 sớm cho request ít quan trọng khi CPU/latency vượt ngưỡng |
| Timeout + circuit breaker | Không để dependency chậm kéo cạn thread |
| Degrade | Tắt gợi ý, review, đếm tồn kho chính xác thời gian thực |
| Bulkhead | Pool riêng cho thanh toán, không bị luồng đọc chiếm |

Hàng tồn kho flash sale: trừ trong Redis bằng lệnh atomic (`DECR` hoặc Lua script) rồi ghi đơn bất đồng bộ qua queue, có đối soát với DB.

Khi sự cố đang diễn ra: giảm thiệt hại trước (rollback, tắt flag, chặn traffic), phân tích sau.

## Mẹo trả lời / Câu hỏi nối tiếp

- Ý ghi điểm: retry storm. Client retry không jitter có thể nhân tải gấp 3 lần đúng lúc hệ thống yếu nhất.
- Nối tiếp: "Autoscaling có đủ không?" — không, khởi động JVM và warm-up mất vài phút, đỉnh đến trong vài giây.
- Nói rõ thứ tự ưu tiên: thà hiện "hết hàng" sai vài giây còn hơn bán vượt tồn kho.
- **Hiểu lầm thường gặp:** hàng đợi không giới hạn giúp không mất request. Hàng đợi vô hạn chỉ biến quá tải thành latency vô hạn và OOM.
