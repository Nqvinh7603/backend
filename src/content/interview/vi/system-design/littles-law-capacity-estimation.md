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

Little's Law: L = λ × W. Số request đang xử lý cùng lúc bằng throughput nhân thời gian xử lý trung bình. 500 QPS × 100 ms là 50 request đồng thời.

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

## 1. Đổi QPS và latency thành số request đồng thời

Dashboard báo 500 request mỗi giây, latency trung bình 100 ms. Vậy lúc nào cũng có khoảng 50 request đang chạy trong service:

```text
L = λ × W
500/s × 0,1 s = 50          // nhớ đổi ms sang giây
2.000/s × 0,015 s = 30 connection DB
```

Dòng cuối áp cùng công thức cho DB: 2.000 query mỗi giây, mỗi query giữ connection 15 ms.

## 2. Tính connection pool, số instance và thời gian chờ của queue

Cần 30 connection mà pool chỉ có 10 thì tối đa chạy được 10 / 0,015 ≈ 667 query mỗi giây. Phần còn lại xếp hàng và latency tăng liên tục.

Có 500 request đồng thời, mỗi instance chạy ổn ở mức 100, thì cần 5 instance, cộng dư 30–50% thành 7 hoặc 8.

Với queue thì dùng W = L / λ. Đang tồn 50.000 message, consumer xử lý 500 message mỗi giây, message vừa vào phải chờ khoảng 100 giây.

## 3. Dependency chậm lên 2 giây làm cạn thread pool

QPS giữ nguyên 100, dependency đang trả lời trong 50 ms thì chỉ 5 thread bận. Nó chậm lên 2 giây thì cần 200 thread, gấp 40 lần và vừa hết mức mặc định của Tomcat. Lúc đó cả những API không gọi dependency này cũng phải chờ thread.

Đặt timeout để chặn W, và dùng bulkhead (pool riêng cho từng dependency) để một chỗ chậm không chiếm hết thread.

## Câu hỏi nối tiếp

- **Vì sao không chạy 100%?** Gần 100% thì thời gian chờ tăng phi tuyến.
- **Virtual thread đổi gì?** Thread không còn là giới hạn, nhưng số connection DB vẫn giới hạn L.
- **Bẫy:** Tăng connection pool khi chính DB đã quá tải thì query tranh nhau CPU và chạy chậm hơn. L tăng, W tăng theo, throughput không lên.
