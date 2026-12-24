---
title: "Bạn chọn số thread và cấu hình cho một thread pool ở production như thế nào?"
level: mid
access: pro
order: 340
subtopic: thread-pools
tags: [thread-pool, performance, capacity]
posts: [executorservice-va-virtual-thread, he-dieu-hanh-kernel-process-thread]
related: [executorservice-thread-pool-basics, java-virtual-threads, process-vs-thread-java]
quiz:
  question: "Endpoint nhận 200 req/s, mỗi request giữ connection DB khoảng 50 ms, Hikari có 10 connection. Tăng thread pool từ 15 lên 100 thì sao?"
  options:
    - "Throughput tăng gần 7 lần vì có nhiều thread xử lý song song hơn"
    - "Latency giảm vì việc được chia cho nhiều thread, mỗi thread làm ít hơn"
    - "Gần như không đổi: thread thứ 11 trở đi chỉ chờ connection"
    - "CPU lên 100% vì thread đang chờ I/O vẫn liên tục đốt CPU"
  answer: 2
  why: "Theo Little's Law chỉ cần khoảng 200 × 0,05 = 10 thread bận, và DB chỉ có 10 connection, nên thread thêm chỉ xếp hàng chờ pool. Kích thước pool phải theo tài nguyên phía sau."
  wrong:
    - "Trần là 10 connection: 10 chia 50 ms là khoảng 200 req/s, bằng đúng tải hiện tại. Thêm thread không nâng trần này."
    - "Một request không được chia cho nhiều thread. Nó vẫn mất chừng đó thời gian ở DB, có khi còn chờ connection lâu hơn."
    - "Thread chờ I/O hay chờ connection thì được park, không tốn CPU."
---

## Trả lời ngắn

**Việc nặng CPU**: khoảng **số core**. **Việc chờ I/O**: theo **Little's Law**, số thread ≈ request mỗi giây × thời gian mỗi request. Rồi giới hạn theo **tài nguyên phía sau**.

```mermaid
flowchart TD
  K{"Loại việc?"} -->|"nặng CPU"| C["≈ số core, N hoặc N+1"]
  K -->|"chờ I/O"| L["Little's Law<br/>throughput × latency"]
  L --> X["Giới hạn theo DB pool,<br/>rate limit đối tác"]
  C --> T["Load test, đo, chỉnh"]
  X --> T
```

**3 ý phải nói:**

1. Pool không lớn hơn được pool DB.
2. Queue có giới hạn, chính sách từ chối rõ.
3. Chỉnh bằng load test.

## 1. Tính thử một ví dụ?

Giống quán có 10 bàn (10 kết nối DB): thuê 100 bồi bàn thì 90 người chỉ đứng chờ bàn trống.

- 200 request/s × 0,05 s = **10** thread bận, thêm dư 50% là 15.
- Hikari chỉ có **10** kết nối, nên thread thứ 11 trở đi chỉ xếp hàng chờ kết nối.
- Tăng pool lên 100 không tăng throughput, chỉ thêm thread chờ.

## 2. Vì sao tránh `Executors.newFixedThreadPool`?

Hàng đợi không giới hạn: tải cao thì task dồn mãi, bộ nhớ phình và latency tăng mà không ai biết. Dùng `ThreadPoolExecutor` với queue có giới hạn và chính sách từ chối.

## 3. Container ảnh hưởng thế nào?

Giới hạn CPU của container làm thread bị "bóp" theo từng đợt: CPU trung bình thấp mà p99 tăng vọt. Đặt số thread CPU theo số core container được cấp.

## Câu hỏi nối tiếp

- **Vận hành pool thế nào?** Đo queue size, thời gian chờ, số task bị từ chối.
- **Tách pool theo loại việc?** Có (bulkhead): việc chậm không ăn hết thread của việc nhanh.
- **Bẫy:** "Pool càng lớn càng nhanh." Thread thừa chỉ tranh nhau tài nguyên phía sau.
