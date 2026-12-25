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
    - "Load test 10–15 lần, pre-scale và warm cache trước giờ G"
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

**Trước sự kiện**: load test, **scale sẵn**, warm cache. **Trong sự kiện**: rate limit, hàng đợi, **load shedding** ưu tiên thanh toán, tắt tính năng phụ. Mục tiêu: **từ chối một phần, không sập toàn bộ**.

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

## 1. Chuẩn bị trước sự kiện gồm gì?

Giống chuẩn bị đám cưới: đặt đủ bàn trước, không đợi khách tới mới đi mượn ghế.

- **Load test với dữ liệu thật** gấp 10–15 lần, tìm nút thắt đầu tiên (thường là DB hoặc cổng thanh toán).
- **Pre-scale** instance và DB, warm cache, **đóng băng deploy**.

Autoscaling cần vài phút, traffic sale tăng trong vài giây.

## 2. Bảo vệ khi quá tải bằng gì?

| Kỹ thuật | Tác dụng |
|---|---|
| Rate limit | Chặn bot, người bấm liên tục |
| Waiting room | San demand đột biến thành tốc độ đều |
| Load shedding | Trả 503 sớm cho request ít quan trọng |
| Bulkhead | Pool riêng cho thanh toán |

## 3. Tồn kho flash sale xử lý sao?

- Trừ trong Redis bằng **lệnh atomic** (`DECR` hoặc Lua).
- Ghi đơn **qua hàng đợi**, có **đối soát** với DB.
- Thà báo hết hàng sai vài giây còn hơn **bán vượt tồn kho**.

## Câu hỏi nối tiếp

- **Retry storm là gì?** Client retry không jitter nhân tải đúng lúc hệ thống yếu nhất.
- **Sự cố đang diễn ra?** Giảm thiệt hại trước (rollback, tắt flag), phân tích sau.
- **Bẫy:** "Tắt rate limit để không từ chối khách nào." Không chặn thì sập toàn bộ, mất cả khách.
