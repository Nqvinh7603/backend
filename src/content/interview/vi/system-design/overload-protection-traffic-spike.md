---
title: "Traffic sắp tăng gấp 10 lần đợt sale, bạn chuẩn bị và chống quá tải thế nào?"
level: senior
access: pro
order: 460
subtopic: scale-reliability
tags: [scalability, resilience, load-shedding]
posts: [nguyen-tac-scalability-performance-availability, giai-quyet-van-de-va-trade-off]
related: [availability-99-5-to-99-95, slow-service-optimization-order, scale-up-vs-scale-out]
quiz:
  question: "Đợt sale dự kiến làm traffic tăng gấp 10 lần lúc 0 giờ. Về capacity, nên làm gì trước sự kiện?"
  options:
    - "Chờ autoscaling tự tăng instance khi traffic tới"
    - "Load test 10–15 lần, pre-scale và warm cache trước giờ G"
    - "Deploy thêm tính năng mới ngay trước sale cho kịp"
    - "Tắt rate limit để không phải từ chối khách nào"
  answer: 1
  why: "Autoscaling cần vài phút để thêm máy, trong khi traffic sale tăng trong vài giây, nên phải scale sẵn. Load test với dữ liệu thật tìm ra nút thắt trước khi khách tìm ra."
---

## Trả lời ngắn

**Trước sự kiện**: load test, **scale trước**, warm cache, chuẩn bị kế hoạch degrade. **Trong sự kiện**: rate limit, queue, **load shedding** ưu tiên thanh toán, tắt tính năng phụ. Mục tiêu: **chậm hoặc từ chối một phần, không sập toàn bộ**.

```mermaid
flowchart TD
  A["Ước lượng đỉnh từng luồng"] --> B["Load test 10–15 lần"]
  B --> C["Scale trước, warm cache,<br/>đóng băng deploy"]
  C --> D["Trong sự kiện:<br/>rate limit, queue"]
  D --> E["Load shedding,<br/>ưu tiên thanh toán"]
```

**3 ý phải nói:**

1. Load test **10–15 lần** với dữ liệu thật để tìm nút thắt; **pre-scale** (không chờ autoscaling), warm cache, **đóng băng deploy**.
2. Rate limit, waiting room, **load shedding**, **bulkhead** riêng cho thanh toán, tắt tính năng phụ bằng feature flag.
3. Tồn kho trừ **atomic trong Redis**, đơn ghi qua queue có đối soát; **từ chối một phần tốt hơn sập toàn bộ**.

## 1. Chuẩn bị trước sự kiện gồm gì?

- **Phân luồng**: xem sản phẩm (đọc, cache được), giỏ hàng, đặt hàng, thanh toán (ghi, không được sai).
- **Load test với dữ liệu thật**, tìm nút thắt đầu tiên: thường là DB, connection pool, hoặc bên thứ ba (cổng thanh toán có quota).
- **Pre-scale** instance và DB, tăng partition/consumer, CDN cho ảnh và trang tĩnh, **đóng băng deploy**.

## 2. Bảo vệ khi quá tải bằng gì?

| Kỹ thuật | Tác dụng |
|---|---|
| Rate limit (token bucket theo user/IP) | Chặn bot và người bấm liên tục |
| Waiting room / queue | San demand đột biến thành tốc độ ổn định |
| Load shedding | Trả 429/503 sớm cho request ít quan trọng khi CPU/latency vượt ngưỡng |
| Timeout + circuit breaker | Dependency chậm không kéo cạn thread |
| Degrade | Tắt gợi ý, review, đếm tồn kho chính xác thời gian thực |
| Bulkhead | Pool riêng cho thanh toán, không bị luồng đọc chiếm |

## 3. Tồn kho flash sale xử lý sao?

- Trừ trong **Redis bằng lệnh atomic** (`DECR` hoặc Lua script).
- Ghi đơn **bất đồng bộ qua queue**, có **đối soát** với DB.
- Thà hiện "hết hàng" sai vài giây còn hơn **bán vượt tồn kho**.

## 4. Sự cố đang diễn ra thì sao?

**Giảm thiệt hại trước** (rollback, tắt flag, chặn traffic), phân tích sau.

## Câu hỏi nối tiếp

- **Autoscaling có đủ không?** Không: khởi động JVM và warm-up mất vài phút, đỉnh tới trong vài giây.
- **Retry storm là gì?** Client retry không jitter có thể nhân tải gấp 3 đúng lúc hệ thống yếu nhất.
- **Bẫy:** "Hàng đợi không giới hạn giúp không mất request." Hàng đợi vô hạn chỉ biến quá tải thành latency vô hạn và OOM.

::::deep[Load shedding chọn request nào để bỏ]
Gắn mức ưu tiên cho từng request (header hoặc theo route): thanh toán > đặt hàng > giỏ hàng > xem sản phẩm > gợi ý. Khi tín hiệu quá tải vượt ngưỡng (latency p99, độ dài hàng đợi, CPU), bỏ từ mức thấp nhất trước và **bỏ sớm ở cửa vào** (gateway) để không tốn tài nguyên xử lý dở. Request bị bỏ trả 503 kèm `Retry-After` để client lùi lại thay vì retry ngay.
::::
