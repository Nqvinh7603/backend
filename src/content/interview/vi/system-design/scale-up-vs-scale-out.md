---
title: "Scale up và scale out khác nhau thế nào? Khi nào chọn cái nào?"
level: junior
access: free
order: 80
tags: [scalability]
posts: [nguyen-tac-scalability-performance-availability]
related: [p99-latency-vs-average, overload-protection-traffic-spike]
---

## Trả lời ngắn

Scale up (vertical) là nâng cấp một máy: thêm CPU, RAM, ổ nhanh hơn. Scale out (horizontal) là thêm máy và chia tải giữa chúng. Scale up đơn giản, không đổi code, nhưng bị giới hạn bởi phần cứng và vẫn là một điểm chết. Scale out gần như không giới hạn và tăng availability, nhưng đòi hỏi service stateless, load balancer và xử lý dữ liệu phân tán.

## Giải thích sâu

| | Scale up | Scale out |
|---|---|---|
| Cách làm | Máy to hơn | Nhiều máy hơn |
| Đổi code | Không | Cần stateless, session ngoài |
| Giới hạn | Phần cứng có hạn, giá tăng phi tuyến | Chi phí điều phối, dữ liệu phân tán |
| Availability | Một điểm chết | Chịu được mất node |
| Hợp với | Database quan hệ giai đoạn đầu | Tầng ứng dụng, cache, NoSQL |

Thực tế thường kết hợp: tầng ứng dụng scale out từ đầu (dễ, vì stateless, session để ở Redis hoặc JWT); database scale up càng lâu càng tốt vì một Postgres trên máy 64 vCPU, 512 GB RAM chịu được rất nhiều, rồi mới thêm read replica (scale out đọc), cuối cùng mới shard (scale out ghi), vì sharding làm mất join, transaction xuyên shard và tăng độ phức tạp vận hành.

Scalability khác performance: performance là một request nhanh cỡ nào; scalability là hệ thống giữ được performance khi tải tăng. Một hệ thống nhanh với 1 user nhưng chậm khi 1.000 user là có vấn đề scalability.

## Mẹo trả lời / Câu hỏi nối tiếp

- Nối tiếp: "Làm sao để service stateless?" — đưa session, upload, cache cục bộ ra ngoài (Redis, S3).
- Ý ghi điểm: nói rõ thứ tự scale database: tối ưu query/index → scale up → read replica → cache → partition/shard.
- Nhắc chi phí: scale out cần thêm monitoring, deploy, cân bằng tải và xử lý lỗi một phần.
- **Hiểu lầm thường gặp:** scale out luôn tốt hơn. Với dữ liệu cần transaction mạnh, scale up thường rẻ và an toàn hơn rất lâu.
