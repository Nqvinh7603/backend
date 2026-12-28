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
  why: "Lỗi do deploy thì thêm server không giúp được, vì mọi instance cùng chạy bản lỗi. Canary chặn bản lỗi ở vài phần trăm traffic, rollback nhanh rút ngắn mỗi sự cố."
  wrong:
    - "Mọi server cùng chạy bản lỗi, nên gấp đôi số máy thì vẫn lỗi y như cũ."
    - "Máy DB mạnh hơn giúp khi DB quá tải, còn downtime ở đây đến từ các lần deploy lỗi."
    - "Cache giảm tải đọc, không chặn được bản deploy lỗi lên production."
---

## Trả lời ngắn

Downtime phải giảm từ khoảng 3,6 giờ xuống 22 phút mỗi tháng. Muốn vậy, hệ thống không còn single point of failure, và sự cố được khắc phục trong vài phút.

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

## 1. Phân loại downtime của 6 tháng gần nhất

Lấy danh sách sự cố 6 tháng qua, ghi cho từng sự cố nguyên nhân và số phút người dùng bị ảnh hưởng, rồi cộng theo nguyên nhân. Thường hơn một nửa rơi vào các lần deploy và đổi cấu hình.

Nếu kết quả đúng như vậy thì thêm server không giúp gì, vì mọi instance cùng chạy bản lỗi. Việc cần làm trước là sửa cách deploy.

## 2. Biện pháp cho từng nguồn downtime

| Nguồn | Biện pháp |
|---|---|
| Deploy lỗi | Canary (thả bản mới cho vài % traffic), rollback < 5 phút |
| Instance/AZ chết | ≥ 3 instance trải 2–3 AZ (vùng datacenter) |
| DB primary chết | Failover tự động (Patroni, RDS Multi-AZ) |
| Dependency chậm | Timeout, circuit breaker |
| Phát hiện chậm | Alert theo SLO, runbook |

Làm từ nguồn chiếm nhiều phút nhất trở xuống.

## 3. Ba thành phần 99,9% nối tiếp chỉ còn 99,7%

```text
99,9% × 99,9% × 99,9% ≈ 99,7%   // ba thành phần nối tiếp
99,95% → error budget ≈ 22 phút/tháng
```

Request phải đi qua cả ba thành phần thì tỉ lệ thành công nhân với nhau, nên mục tiêu 99,95% đòi từng thành phần phải cao hơn thế. Khoảng 22 phút được phép hỏng gọi là error budget. Dùng hết trong tháng thì tạm dừng release tính năng mới.

## Câu hỏi nối tiếp

- **Đo availability thế nào?** Tính tỉ lệ request thành công ở phía người dùng. Server vẫn bật mà trả lỗi thì vẫn là downtime.
- **Có đáng tiền không?** Hỏi luồng nào cần 99,95%. Thanh toán thì có thể đáng, trang admin thường không cần.
- **Bẫy:** Ba instance cùng gọi một DB không có failover thì DB chết là cả ba cùng lỗi. Thêm server chỉ giúp khi thứ hỏng là một server.
