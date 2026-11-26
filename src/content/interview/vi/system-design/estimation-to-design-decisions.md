---
title: "Ước lượng xong 30K QPS đọc, bạn ra quyết định thiết kế gì tiếp theo?"
level: senior
access: pro
order: 70
tags: [estimation, caching, scalability]
posts: [uoc-luong-back-of-the-envelope]
related: [back-of-envelope-qps-and-downtime, littles-law-capacity-estimation, design-url-shortener]
---

## Trả lời ngắn

Con số chỉ có ý nghĩa khi nó đổi được thiết kế. 30K QPS đọc vượt sức một database đơn lẻ, nên cần cache (Redis, CDN) với hit rate mục tiêu ~90–95% để DB chỉ còn 1,5–3K QPS, cộng read replica và nhiều instance stateless sau load balancer. Đồng thời xem tỉ lệ đọc/ghi, kích thước working set và tính toán dư bao nhiêu cho đỉnh.

## Giải thích sâu

Chuỗi suy luận nên nói ra:

| Con số | Hệ quả thiết kế |
|---|---|
| 30K QPS đọc, 300 QPS ghi | Read-heavy 100:1 → tối ưu đường đọc, cache-aside |
| Working set 20% hot ≈ 50 GB | Vừa một cụm Redis vài node → cache được |
| Hit rate 95% → DB 1,5K QPS | Một primary + 2 replica đủ, chưa cần shard |
| 300 QPS ghi × 1 KB × 5 năm ≈ 50 TB | Ghi vượt một node lâu dài → kế hoạch shard/partition |
| p99 < 50 ms | Không gọi đồng bộ chuỗi dài, cache gần client |

Ước lượng thừa hay sát? Ước lượng **thừa** cho những thứ khó đổi sau: số partition Kafka, độ dài ID/mã, khoá shard, dung lượng dài hạn; đổi sau rất đắt. Ước lượng **sát** cho thứ co giãn được và tốn tiền ngay: số instance, kích thước cache, autoscaling. Hệ số dư hợp lý 2–3 lần cho đỉnh, 10 lần cho thiết kế schema/ID.

Kiểm tra chéo bằng Little's Law: 30K QPS × 5 ms (Redis) = 150 request đồng thời, rất dễ; nhưng 1,5K QPS cache miss × 20 ms DB = 30 connection, cần pool tương ứng.

## Mẹo trả lời / Câu hỏi nối tiếp

- Nói "vì X nên Y": mỗi con số dẫn tới một quyết định, đừng ước lượng rồi bỏ đó.
- Nối tiếp: "Cache chết thì sao?" — 30K QPS dội thẳng DB; cần request coalescing, giới hạn tải và warm-up.
- Ý ghi điểm Senior: phân biệt quyết định đảo ngược được (scale instance) và không đảo ngược được (sharding key).
- **Hiểu lầm thường gặp:** QPS lớn thì phải microservices. Quy mô chủ yếu giải bằng cache, replica và stateless scaling, không phải bằng tách service.
