---
title: "Scale up và scale out khác nhau thế nào? Khi nào chọn cái nào?"
level: junior
access: free
order: 410
subtopic: scale-reliability
tags: [scalability]
posts: [nguyen-tac-scalability-performance-availability]
related: [p99-latency-vs-average, overload-protection-traffic-spike]
quiz:
  question: "App lưu session trong RAM của từng instance. Muốn scale out sau load balancer, cần đổi gì trước?"
  options:
    - "Đưa session ra Redis hoặc dùng JWT để app stateless"
    - "Nâng RAM từng máy để giữ được nhiều session hơn"
    - "Không cần đổi gì, load balancer tự đồng bộ session"
    - "Shard database trước rồi mới thêm instance app"
  answer: 0
  why: "Scale out cần mọi instance xử lý được mọi request, nên state phải ra khỏi RAM của từng máy. Nâng RAM là scale up; load balancer không đồng bộ session giữa các máy."
---

## Trả lời ngắn

**Scale up** (mở rộng dọc) là nâng cấp một máy; **scale out** (mở rộng ngang) là thêm máy và chia tải. Scale up **đơn giản, không đổi code** nhưng có trần và là **một điểm chết**; scale out gần như không giới hạn nhưng cần **service stateless**, load balancer và xử lý dữ liệu phân tán.

```mermaid
flowchart TD
  A["Tầng app stateless"] -->|"scale out sớm"| N["Thêm instance sau LB"]
  D["Database"] --> Q["Tối ưu query, index"]
  Q --> U["Scale up"]
  U --> R["Read replica, cache"]
  R --> S["Shard sau cùng"]
```

**3 ý phải nói:**

1. **Scale up**: đơn giản, giá tăng phi tuyến, có trần phần cứng, vẫn là **một điểm chết**.
2. **Scale out**: chịu được mất node, cần **service stateless** (session ở Redis hoặc JWT) và chịu phức tạp phân tán.
3. App **scale out từ đầu**; DB **scale up lâu nhất có thể**, shard sau cùng. Scalability là **giữ performance khi tải tăng**.

## 1. Hai cách so với nhau thế nào?

| | Scale up | Scale out |
|---|---|---|
| Cách làm | Máy to hơn | Nhiều máy hơn |
| Đổi code | Không | Cần stateless, session ở ngoài |
| Giới hạn | Phần cứng có hạn, giá tăng phi tuyến | Chi phí điều phối, dữ liệu phân tán |
| Availability | Một điểm chết | Chịu được mất node |
| Hợp với | DB quan hệ giai đoạn đầu | Tầng ứng dụng, cache, NoSQL |

## 2. Thực tế kết hợp ra sao?

- **Tầng ứng dụng**: scale out từ đầu, vì stateless dễ (session ở Redis hoặc JWT).
- **Database**: scale up càng lâu càng tốt; một Postgres trên máy 64 vCPU, 512 GB RAM chịu được rất nhiều.

## 3. Database scale theo thứ tự nào?

1. Tối ưu **query/index**.
2. **Scale up**.
3. **Read replica** (scale out phần đọc).
4. **Cache**.
5. **Partition/shard** (scale out phần ghi), làm sau cùng vì mất join, mất transaction xuyên shard, vận hành phức tạp hơn.

## 4. Scalability khác performance chỗ nào?

- **Performance**: một request nhanh cỡ nào.
- **Scalability**: giữ được performance khi tải tăng.
- Nhanh với 1 user nhưng chậm với 1.000 user là vấn đề **scalability**.

## Câu hỏi nối tiếp

- **Làm service stateless thế nào?** Đưa session, file upload, cache cục bộ ra ngoài (Redis, S3).
- **Scale out tốn thêm gì?** Monitoring, deploy, cân bằng tải, xử lý lỗi một phần.
- **Scale up có downtime không?** Thường có: đổi cỡ VM hay thêm RAM cần khởi động lại. Với DB, nâng replica trước, failover sang nó, rồi nâng máy cũ; với app, scale out thì không cần dừng.
- **Bẫy:** "Scale out luôn tốt hơn." Với dữ liệu cần transaction mạnh, scale up thường rẻ và an toàn hơn trong thời gian rất dài.

::::deep[Vì sao giá scale up tăng phi tuyến]
Máy gấp đôi cấu hình thường đắt hơn gấp đôi, và ở đỉnh dòng sản phẩm giá tăng rất nhanh vì phần cứng đặc biệt. Thêm nữa, có trần cứng: một máy chỉ có tối đa bấy nhiêu socket và RAM. Nhưng trước khi chạm trần đó, chi phí của shard (viết lại truy vấn, mất transaction chung, migration dữ liệu, thêm người vận hành) thường lớn hơn nhiều so với hoá đơn máy to.
::::
