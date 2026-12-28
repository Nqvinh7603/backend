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

Việc nặng CPU thì lấy khoảng bằng số core. Việc chờ I/O thì tính theo Little's Law: request mỗi giây × thời gian mỗi request, rồi so với DB pool phía sau.

```mermaid
flowchart TD
  K{"Loại việc?"} -->|"nặng CPU"| C["≈ số core, N hoặc N+1"]
  K -->|"chờ I/O"| L["Little's Law<br/>throughput × latency"]
  L --> X["Giới hạn theo DB pool,<br/>rate limit đối tác"]
  C --> T["Load test, đo, chỉnh"]
  X --> T
```

**3 ý phải nói:**

1. DB pool là trần, thêm thread không vượt được.
2. Queue có giới hạn, chính sách từ chối rõ.
3. Chỉnh bằng load test.

## 1. 200 request mỗi giây cần 10 thread

Mỗi request giữ connection 50 ms. Lấy 200 × 0,05 ra 10 thread bận cùng lúc, thêm 50% dự phòng là 15.

Giờ nhìn xuống Hikari: có 10 connection, mỗi cái phục vụ 20 request một giây, tổng cộng đúng 200. Tăng pool lên 100 thread thì vẫn 200 request mỗi giây, 90 thread đứng chờ connection. Thứ cần sửa là câu query 50 ms hoặc số connection.

## 2. Queue của `newFixedThreadPool` không có đáy

`Executors.newFixedThreadPool(15)` dùng hàng đợi không giới hạn. Task tới nhanh hơn xử lý thì cứ dồn lại, không có lỗi nào cho tới khi `OutOfMemoryError`. Tự tạo `ThreadPoolExecutor` với `ArrayBlockingQueue` có cỡ cụ thể và chính sách từ chối. `CallerRunsPolicy` bắt người gọi tự làm nên tải vào chậm lại; `AbortPolicy` ném lỗi ngay.

## 3. Container 2 CPU mà chạy 8 thread tính toán

Kubernetes tính giới hạn CPU theo chu kỳ 100 ms, nên 2 CPU là 200 ms CPU mỗi chu kỳ. Node có đủ core thì 8 thread tiêu hết trong 25 ms rồi cả container đứng 75 ms. Request rơi vào quãng đó bị chậm, p99 vọt lên. Việc nặng CPU thì đặt số thread theo CPU của container, ở đây là 2.

## Câu hỏi nối tiếp

- **Vận hành pool thế nào?** Đo độ dài queue, thời gian chờ trong queue và số task bị từ chối.
- **Có tách pool theo loại việc không?** Có (bulkhead), để việc chậm không ăn hết thread của việc nhanh.
- **Bẫy:** Thấy chậm là tăng số thread. Nếu nghẽn ở DB thì chỉ có thêm người xếp hàng, đo thời gian chờ connection trước đã.
