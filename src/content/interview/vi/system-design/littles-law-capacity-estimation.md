---
title: "Little's Law là gì và bạn dùng nó để ước lượng capacity thế nào?"
level: mid
access: free
order: 320
subtopic: estimation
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
---

## Trả lời ngắn

**Little's Law: L = λ × W**: số request đang xử lý đồng thời bằng **throughput** nhân **thời gian xử lý trung bình**; **1.000 QPS × 200 ms ≈ 200 request** chạy cùng lúc. Đúng cho mọi hệ thống ổn định, không cần giả định phân phối.

```mermaid
flowchart TD
  A["λ: 1.000 QPS"] --> X["L = λ × W"]
  B["W: 200 ms"] --> X
  X --> R["≈ 200 request đồng thời"]
  R --> P["Cỡ pool, instance, consumer"]
```

**3 ý phải nói:**

1. Dùng để tính **connection pool, số instance, consumer**, và thời gian tiêu backlog (**W = L / λ**).
2. Nhắm **60–70% utilization**, tính theo **p99** khi cần, cộng dư cho đỉnh và khi mất một node.
3. **W tăng thì L tăng**: dependency chậm làm cạn thread pool; **timeout và bulkhead** giữ L trong giới hạn.

## 1. Công thức dùng thế nào?

```text
L = λ × W
2000 req/s × 0,015 s = 30 connection DB đồng thời
W = L / λ   → 50.000 message tồn ÷ 500/s = 100 giây để tiêu hết
```

## 2. Áp vào bài toán thực tế ra sao?

- **Connection pool**: 2.000 QPS, mỗi request giữ connection 15 ms → ~**30** connection. Pool 10 thì request xếp hàng, latency tăng vọt.
- **Số instance**: 5.000 QPS × 100 ms = 500 đồng thời; mỗi instance ổn ở 100 → **5 instance**, cộng dư 30–50% cho đỉnh và khi mất một node.
- **Kafka consumer**: 10K message/s × 20 ms → **200 luồng** song song; xử lý tuần tự trong partition thì cần ≥ 200 partition hoặc xử lý song song trong consumer.

## 3. Giới hạn của định luật?

- Dùng **giá trị trung bình** ở trạng thái ổn định.
- Utilization gần 100% thì thời gian chờ **tăng phi tuyến** → nhắm pool chạy **60–70%**.
- Với tail latency, tính theo **p99** thay vì trung bình.

## 4. Vì sao dependency chậm làm cạn thread pool?

- QPS không đổi, nhưng **W tăng** → **L tăng** theo.
- Dependency từ 50 ms lên 2 s: số thread bận nhân 40 lần.
- Chặn bằng **timeout** và **bulkhead** để giới hạn L.

## Câu hỏi nối tiếp

- **Virtual thread có đổi phép tính không?** Thread không còn là nút thắt, nhưng **connection DB** vẫn giới hạn L.
- **Kết hợp với gì để an toàn?** Timeout và bulkhead để giới hạn L khi W tăng bất thường.
- **Bẫy:** "Tăng pool size luôn giúp." Nếu nút thắt là database, tăng L chỉ làm W tăng theo.

::::deep[Vì sao gần 100% utilization lại tệ]
Theo lý thuyết hàng đợi (ví dụ mô hình M/M/1), thời gian chờ tỉ lệ với ρ/(1−ρ), với ρ là utilization. Ở 50% chờ bằng 1 lần thời gian xử lý, 80% là 4 lần, 90% là 9 lần, 99% là 99 lần. Vì vậy pool "vừa đủ" theo Little's Law sẽ vỡ ở đỉnh; dư 30–50% là để giữ ρ ở vùng an toàn.
::::
