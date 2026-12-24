---
title: "Scale up và scale out khác nhau thế nào? Khi nào chọn cái nào?"
level: junior
access: pro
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
  wrong:
    - "Đó là scale up. Session vẫn nằm riêng từng máy, request sang instance khác là mất đăng nhập."
    - "Load balancer chỉ chuyển request. Giỏi lắm nó ghim client vào một máy bằng sticky session, không chép session sang máy khác."
    - "Shard DB giải quyết DB quá lớn, không liên quan tới session nằm trong RAM của app."
---

## Trả lời ngắn

**Scale up** là nâng cấp một máy; **scale out** là thêm máy và chia tải. Scale up **đơn giản** nhưng có trần; scale out gần như vô hạn nhưng cần **stateless**.

```mermaid
flowchart TD
  A["Tầng app stateless"] -->|"scale out sớm"| N["Thêm instance sau LB"]
  D["Database"] --> Q["Tối ưu query, index"]
  Q --> U["Scale up"]
  U --> R["Read replica, cache"]
  R --> S["Shard sau cùng"]
```




**3 ý phải nói:**

1. Scale up có trần, vẫn một điểm chết.
2. Scale out cần stateless.
3. App scale out sớm, DB scale up lâu nhất.

## 1. Hai cách so với nhau thế nào?

Giống chở hàng: mua xe tải to hơn (scale up) hay thuê thêm nhiều xe nhỏ (scale out).

| | Scale up | Scale out |
|---|---|---|
| Cách làm | Máy to hơn | Nhiều máy hơn |
| Đổi code | Không | Cần stateless |
| Giới hạn | Phần cứng có hạn | Phức tạp phân tán |
| Availability | Một điểm chết | Chịu được mất node |

## 2. Vì sao cần stateless?

Session nằm trong RAM từng máy thì request sau tới máy khác là **mất đăng nhập**. Đưa session ra **Redis** hoặc dùng **JWT** để máy nào cũng xử lý được mọi request. Load balancer không tự đồng bộ session.

## 3. Database scale theo thứ tự nào?

1. Tối ưu query, index.
2. Scale up.
3. Read replica, cache.
4. Shard, làm sau cùng vì mất join và transaction chung.

## Câu hỏi nối tiếp

- **Scalability khác performance?** Performance là một request nhanh cỡ nào; scalability là giữ được tốc độ khi tải tăng.
- **Scale up có downtime?** Thường có, vì phải khởi động lại máy.
- **Bẫy:** "Scale out luôn tốt hơn." Với dữ liệu cần transaction mạnh, scale up rẻ và an toàn rất lâu.
