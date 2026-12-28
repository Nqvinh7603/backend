---
status: hidden
title: "Traffic sắp tăng gấp 10 lần đợt sale, bạn chuẩn bị và chống quá tải thế nào?"
level: senior
access: pro
order: 460
subtopic: scale-reliability
tier: extended
tags: [scalability, resilience, load-shedding]
posts: [nguyen-tac-scalability-performance-availability, giai-quyet-van-de-va-trade-off]
related: [availability-99-5-to-99-95, slow-service-optimization-order, scale-up-vs-scale-out]
quiz:
  question: "Đợt sale dự kiến làm traffic tăng gấp 10 lần lúc 0 giờ. Về capacity, nên làm gì trước sự kiện?"
  options:
    - "Chờ autoscaling tự tăng instance khi traffic tới"
    - "Load test 10–15 lần, pre-scale và warm cache trước giờ mở bán"
    - "Deploy thêm tính năng mới ngay trước sale cho kịp"
    - "Tắt rate limit để không phải từ chối khách nào"
  answer: 1
  why: "Autoscaling cần vài phút để thêm máy, trong khi traffic sale tăng trong vài giây, nên phải scale sẵn. Load test với dữ liệu thật tìm ra nút thắt trước khi khách tìm ra."
  wrong:
    - "Autoscaling mất vài phút để thêm máy, còn traffic sale tăng trong vài giây. Máy mới lên thì hệ thống đã quá tải."
    - "Deploy sát giờ là thêm rủi ro lỗi đúng lúc đông nhất. Trước sự kiện lớn người ta thường đóng băng thay đổi."
    - "Bỏ rate limit thì khi quá tải mọi khách đều lỗi. Từ chối một phần mới giữ được phần còn lại."
---

## Trả lời ngắn

Trước sự kiện thì load test, scale sẵn, warm cache. Trong sự kiện thì rate limit, xếp hàng và từ chối bớt request ít quan trọng để hệ thống không sập toàn bộ.

```mermaid
flowchart TD
  A["Ước lượng đỉnh từng luồng"] --> B["Load test 10–15 lần"]
  B --> C["Scale trước, warm cache,<br/>đóng băng deploy"]
  C --> D["Trong sự kiện:<br/>rate limit, queue"]
  D --> E["Load shedding,<br/>ưu tiên thanh toán"]
```

**3 ý phải nói:**

1. Load test 10–15 lần, pre-scale.
2. Load shedding, bulkhead cho thanh toán.
3. Trừ tồn kho atomic trong Redis.

## 1. Load test 10–15 lần rồi scale sẵn trước giờ mở bán

Ngày thường checkout nhận 200 QPS thì lúc sale có thể lên 2.000. Load test ở mức 2.000–3.000 QPS với dữ liệu giống thật để tìm nút thắt, thường là DB hoặc cổng thanh toán.

Trước giờ mở bán, tăng sẵn instance và DB, nạp cache, ngừng deploy. Autoscaling cần vài phút để thêm máy, còn traffic sale tăng trong vài giây.

## 2. Rate limit, waiting room, load shedding và bulkhead

Rate limit đứng ngoài cùng, chặn bot và người bấm liên tục. Waiting room cho khách vào dần theo tốc độ hệ thống chịu được.

Service vẫn quá tải thì load shedding trả 503 ngay cho request ít quan trọng, như gợi ý sản phẩm. Bulkhead cho thanh toán một pool riêng, API khác không chiếm được.

## 3. Trừ tồn kho flash sale bằng lệnh atomic trong Redis

Hai request cùng đọc "còn 1" rồi cùng trừ là bán vượt tồn kho. `DECR` đọc và trừ trong một bước: kết quả âm là đã hết hàng. Muốn kiểm tra trước khi trừ thì dùng Lua script.

Trừ xong thì đẩy đơn vào hàng đợi để ghi DB, kèm job đối soát hai bên. Báo hết hàng nhầm vài giây vẫn hơn huỷ đơn đã bán.

## Câu hỏi nối tiếp

- **Retry storm là gì?** Client cùng retry ngay, không có jitter, làm tải tăng đúng lúc hệ thống đang yếu.
- **Đang có sự cố thì làm gì trước?** Giảm thiệt hại (rollback, tắt flag), tìm nguyên nhân sau.
- **Bẫy:** Tắt rate limit để khỏi từ chối khách thì mọi request cùng timeout, không ai mua được hàng.
