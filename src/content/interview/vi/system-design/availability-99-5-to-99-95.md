---
title: "Bạn nâng availability của một hệ thống từ 99,5% lên 99,95% thế nào?"
level: senior
access: pro
order: 450
subtopic: scale-reliability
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

1. **Đo trước**: downtime đến từ deploy, dependency hay hạ tầng; lỗi do deploy thì **thêm server không cứu được**.
2. Bỏ **điểm chết đơn lẻ**: ≥ 3 instance trải 2–3 AZ, **DB failover tự động**; deploy canary, **rollback dưới 5 phút**.
3. Cô lập dependency (timeout, circuit breaker), **alert theo SLO/burn rate**, giảm **MTTR**, dùng error budget điều tốc độ release.

## 1. Downtime hiện nay đến từ đâu?

- Phân loại downtime **6 tháng qua** trước khi làm gì.
- Thường **hơn 50%** đến từ **deploy và thay đổi cấu hình**; phần còn lại từ dependency, database, hạ tầng.

## 2. Mỗi nguồn downtime xử lý thế nào?

| Nguồn | Biện pháp |
|---|---|
| Deploy lỗi | Rolling/canary, health check, feature flag, rollback < 5 phút |
| Instance/AZ chết | ≥ 3 instance trải 2–3 AZ, load balancer bỏ node hỏng |
| DB primary chết | Replica đồng bộ + failover tự động (Patroni, RDS Multi-AZ), RTO < 1 phút |
| Dependency chậm/chết | Timeout, retry có jitter, circuit breaker, bulkhead, fallback |
| Quá tải | Autoscaling, rate limit, load shedding |
| Phát hiện chậm | Alert theo SLO/burn rate, on-call, runbook |

## 3. Toán availability nói gì?

```text
99,9% × 99,9% × 99,9% ≈ 99,7%   // ba thành phần nối tiếp
mục tiêu 99,95% → error budget 0,05% ≈ 22 phút/tháng
```

- Thành phần trên đường chính phải **≥ 99,99%** hoặc được dự phòng.
- **Error budget** quyết định tốc độ release: hết budget thì dừng tính năng mới, tập trung ổn định.

## 4. Có đáng tiền không?

- Mỗi số 9 thêm vào thường **tăng chi phí đáng kể**: hạ tầng gấp đôi, multi-AZ, on-call.
- Hỏi lại: doanh nghiệp cần 99,95% cho **luồng nào** (thanh toán? hay cả trang admin?).

## Câu hỏi nối tiếp

- **MTBF hay MTTR quan trọng hơn?** Ở mức này, giảm **MTTR** (thời gian khôi phục) thường rẻ hơn ngăn mọi lỗi (tăng MTBF).
- **Đo availability thế nào?** Tỉ lệ request thành công từ phía người dùng, không phải uptime server.
- **Bẫy:** "Thêm server là tăng availability." Nếu lỗi chủ yếu do deploy hoặc dependency chung, thêm server không đổi được gì.

::::deep[Kiểm chứng failover thay vì chỉ cấu hình]
Cấu hình failover chưa từng chạy thì coi như chưa có. Lên lịch **game day** và **chaos testing**: tắt một AZ, kill primary DB, làm chậm một dependency, rồi đo thời gian phát hiện và khôi phục thật. Kết quả thường lộ ra timeout sai, connection pool không tự kết nối lại, hoặc DNS cache giữ địa chỉ cũ.
::::
