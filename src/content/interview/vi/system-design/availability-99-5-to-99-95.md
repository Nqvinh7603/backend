---
status: hidden
title: "Bạn nâng availability của một hệ thống từ 99,5% lên 99,95% thế nào?"
level: senior
access: pro
order: 450
subtopic: scale-reliability
tier: extended
tags: [availability, reliability, sre]
posts: [nguyen-tac-scalability-performance-availability]
related: [back-of-envelope-qps-and-downtime, overload-protection-traffic-spike, cap-theorem-in-system-design]
quiz:
  question: "Đo xong thấy phần lớn downtime đến từ các lần deploy lỗi. Bước nào giúp nhiều nhất để lên 99,95%?"
  options:
    - "Tăng gấp đôi số server để đỡ tải trong lúc deploy"
    - "Deploy canary và rollback tự động dưới 5 phút"
    - "Chuyển DB sang máy cấu hình mạnh hơn"
    - "Thêm Redis cache để giảm tải đọc cho DB"
  answer: 1
  why: "Lỗi do deploy thì thêm server không cứu được, vì mọi instance cùng chạy bản lỗi. Canary chặn bản lỗi ở vài phần trăm traffic, rollback nhanh rút ngắn mỗi sự cố."
  wrong:
    - "Mọi server cùng chạy bản lỗi, nên gấp đôi số máy thì vẫn lỗi y như cũ."
    - "Máy DB mạnh hơn giúp khi DB quá tải, còn downtime ở đây đến từ các lần deploy lỗi."
    - "Cache giảm tải đọc, không chặn được bản deploy lỗi lên production."
---

## Trả lời ngắn

Từ ~3,6 giờ xuống **~22 phút downtime mỗi tháng** nghĩa là **không còn điểm chết đơn lẻ** và mỗi sự cố được phát hiện, khắc phục **trong vài phút**.

```mermaid
flowchart TD
  A["Đo nguồn downtime"] --> B["Bỏ điểm chết đơn lẻ"]
  B --> C["Deploy an toàn, rollback nhanh"]
  C --> D["Cô lập dependency"]
  D --> E["Alert theo SLO"]
```




**3 ý phải nói:**

1. Đo xem downtime đến từ đâu trước.
2. Deploy canary, rollback dưới 5 phút.
3. Nhiều AZ, DB failover tự động.

## 1. Downtime hiện nay đến từ đâu?

Giống chữa bệnh: phải chẩn đoán trước rồi mới kê thuốc. Phân loại downtime **6 tháng qua**: thường **hơn một nửa** đến từ **deploy và đổi cấu hình**. Lỗi do deploy thì **thêm server không cứu được**, vì mọi instance cùng chạy bản lỗi.

## 2. Mỗi nguồn xử lý thế nào?

| Nguồn | Biện pháp |
|---|---|
| Deploy lỗi | Canary (thả bản mới cho vài % traffic), rollback < 5 phút |
| Instance/AZ chết | ≥ 3 instance trải 2–3 AZ (vùng datacenter) |
| DB primary chết | Failover tự động (Patroni, RDS Multi-AZ) |
| Dependency chậm | Timeout, circuit breaker |
| Phát hiện chậm | Alert theo SLO, runbook |

## 3. Toán availability nói gì?

```text
99,9% × 99,9% × 99,9% ≈ 99,7%   // ba thành phần nối tiếp
99,95% → error budget ≈ 22 phút/tháng
```

**Error budget** (phần downtime được phép) quyết định tốc độ release: hết budget thì dừng tính năng mới.

## Câu hỏi nối tiếp

- **Đo availability thế nào?** Tỉ lệ request thành công phía người dùng, không phải uptime server.
- **Có đáng tiền không?** Hỏi luồng nào cần 99,95%: thanh toán hay cả trang admin.
- **Bẫy:** "Thêm server là tăng availability." Lỗi do deploy hay dependency chung thì thêm server không đổi gì.
