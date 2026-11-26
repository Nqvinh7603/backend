---
title: "Bạn nâng availability của một hệ thống từ 99,5% lên 99,95% thế nào?"
level: senior
access: pro
order: 130
tags: [availability, reliability, sre]
posts: [nguyen-tac-scalability-performance-availability]
related: [back-of-envelope-qps-and-downtime, overload-protection-traffic-spike, cap-theorem-in-system-design]
---

## Trả lời ngắn

Từ ~3,6 giờ xuống ~22 phút downtime mỗi tháng nghĩa là không được còn điểm chết đơn lẻ và mỗi sự cố phải được phát hiện, khắc phục trong vài phút. Cần: đo downtime thật hiện nay đến từ đâu, dự phòng mọi tầng (nhiều instance, nhiều AZ, database có failover tự động), deploy an toàn (canary, rollback nhanh), cô lập lỗi dependency (timeout, circuit breaker, degrade) và giám sát theo SLO.

## Giải thích sâu

Bắt đầu bằng dữ liệu: phân loại downtime 6 tháng qua. Thường > 50% đến từ deploy và thay đổi cấu hình, phần còn lại từ dependency, database, hạ tầng.

| Nguồn downtime | Biện pháp |
|---|---|
| Deploy lỗi | Rolling/canary, health check, feature flag, rollback < 5 phút |
| Một instance/AZ chết | ≥ 3 instance trải 2–3 AZ, load balancer bỏ node hỏng |
| Database primary chết | Replica đồng bộ + failover tự động (Patroni, RDS Multi-AZ), RTO < 1 phút |
| Dependency chậm/chết | Timeout, retry có jitter, circuit breaker, bulkhead, fallback |
| Quá tải | Autoscaling, rate limit, load shedding |
| Phát hiện chậm | Alert theo SLO/burn rate, on-call, runbook |

Kiểm tra toán: ba thành phần nối tiếp mỗi cái 99,9% chỉ cho ~99,7%, nên các thành phần trên đường chính phải ≥ 99,99% hoặc được dự phòng. Error budget 0,05% (~22 phút/tháng) dùng để quyết định tốc độ release: hết budget thì dừng tính năng mới, tập trung ổn định.

Mỗi số 9 thêm vào thường tăng chi phí đáng kể (hạ tầng gấp đôi, multi-AZ, on-call), nên cần xác nhận doanh nghiệp thực sự cần 99,95% cho luồng nào.

## Mẹo trả lời / Câu hỏi nối tiếp

- Phân biệt MTBF và MTTR: ở mức này, giảm thời gian khôi phục thường rẻ hơn ngăn mọi lỗi.
- Ý ghi điểm: chaos testing, game day, kiểm tra failover định kỳ chứ không chỉ cấu hình.
- Nối tiếp: "Đo availability thế nào?" — tỉ lệ request thành công từ phía người dùng, không phải uptime của server.
- **Hiểu lầm thường gặp:** thêm server là tăng availability. Nếu lỗi chủ yếu do deploy hoặc dependency chung, thêm server không đổi được gì.
