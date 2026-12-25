---
title: "Little's Law là gì và bạn dùng nó để ước lượng capacity thế nào?"
level: mid
access: pro
order: 320
subtopic: estimation
tier: extended
tags: [estimation, capacity, performance]
posts: [uoc-luong-back-of-the-envelope]
related: [back-of-envelope-qps-and-downtime, slow-service-optimization-order]
quiz:
  question: "Service nhận 500 QPS, mỗi request mất trung bình 100 ms. Theo Little's Law, có khoảng bao nhiêu request đang xử lý đồng thời?"
  options:
    - "5"
    - "50"
    - "500"
    - "5.000"
  answer: 1
  why: "L = λ × W = 500/s × 0,1 s = 50. Hay nhầm thành 500 khi quên đổi 100 ms sang giây; con số này dùng để chọn cỡ thread pool, connection pool."
  wrong:
    - "5 chỉ đúng khi mỗi request mất 10 ms: 500 × 0,01 s."
    - "500 là khi nhân với 1 giây, tức quên đổi 100 ms thành 0,1 s."
    - "5.000 ứng với mỗi request mất 10 giây. Với 0,1 s thì chỉ 50."
---

## Trả lời ngắn

**Little's Law: L = λ × W**: số request đang xử lý đồng thời bằng **throughput** nhân **thời gian xử lý trung bình**. **500 QPS × 100 ms = 50 request** chạy cùng lúc.

```mermaid
flowchart TD
  A["λ: 1.000 QPS"] --> X["L = λ × W"]
  B["W: 200 ms"] --> X
  X --> R["≈ 200 request đồng thời"]
  R --> P["Cỡ pool, instance, consumer"]
```




**3 ý phải nói:**

1. Tính pool, số instance, consumer.
2. Nhắm 60–70% utilization.
3. W tăng thì L tăng.

## 1. Công thức dùng thế nào?

Giống quán cà phê: 30 khách/giờ, mỗi khách ngồi 2 giờ thì lúc nào cũng có khoảng 60 người trong quán.

```text
L = λ × W
500/s × 0,1 s = 50          // nhớ đổi ms sang giây
2.000/s × 0,015 s = 30 connection DB
```

## 2. Áp vào thực tế ra sao?

- **Connection pool**: 30 connection cần; pool 10 thì request xếp hàng, latency tăng vọt.
- **Số instance**: 500 đồng thời, mỗi instance ổn ở 100 → **5 instance**, cộng dư 30–50%.
- **Backlog**: W = L / λ; 50.000 message tồn ÷ 500/s = 100 giây.

## 3. Vì sao dependency chậm làm cạn thread pool?

QPS không đổi nhưng **W tăng** nên **L tăng**: dependency từ 50 ms lên 2 s là số thread bận gấp 40. Chặn bằng **timeout** và **bulkhead** (pool riêng cho từng dependency).

## Câu hỏi nối tiếp

- **Vì sao không chạy 100%?** Gần 100% thì thời gian chờ tăng phi tuyến.
- **Virtual thread đổi gì?** Thread hết là nút thắt, nhưng connection DB vẫn giới hạn L.
- **Bẫy:** "Tăng pool size luôn giúp." Nút thắt là DB thì tăng L chỉ làm W tăng theo.
