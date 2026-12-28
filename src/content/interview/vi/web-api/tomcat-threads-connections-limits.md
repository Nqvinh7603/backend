---
title: "Tomcat mặc định 200 thread: request thứ 201 và kết nối thứ 9.000 gặp chuyện gì?"
level: senior
access: max
order: 460
subtopic: failure-handling
tags: [tomcat, thread-pool, connections, virtual-threads]
posts: [io-model-epoll-va-file-descriptor]
related: [io-models-blocking-epoll-virtual-threads, file-descriptor-too-many-open-files, java-high-cpu-hang-troubleshooting]
quiz:
  question: "Tomcat `maxThreads=200` đang bận cả 200 thread. Request thứ 201 đến trên một connection đã mở. Chuyện gì xảy ra?"
  options:
    - "Bị từ chối ngay với `503 Service Unavailable`"
    - "Tomcat tạo thêm thread thứ 201 vượt giới hạn"
    - "Chờ trong hàng đợi tới khi có thread rảnh, latency tăng"
    - "Connection bị reset ngay lập tức"
  answer: 2
  why: "`maxThreads` giới hạn số request xử lý đồng thời, không phải số kết nối; request thứ 201 chờ thread rảnh. Từ chối hay timeout chỉ xảy ra khi vượt `maxConnections` và backlog cũng đầy."
  wrong:
    - "Hết thread thì Tomcat không trả `503`. Request nằm chờ, và client chỉ thấy chậm hơn."
    - "`maxThreads` là trần cứng của pool. Tomcat không tạo thread vượt con số đó."
    - "Connection đã được nhận thì vẫn giữ nguyên. Thiếu thread không làm Tomcat reset nó."
---

## Trả lời ngắn

`maxThreads` (200) giới hạn request xử lý cùng lúc, `maxConnections` (8.192) giới hạn kết nối. Request thứ 201 chờ thread rảnh. Kết nối vượt mức vào hàng chờ OS, đầy thì timeout.

```mermaid
flowchart TD
  C["client"] --> Q["kernel backlog<br/>acceptCount 100"]
  Q --> A["Acceptor + Poller<br/>maxConnections 8192"]
  A --> E["Executor<br/>maxThreads 200"]
  Q -->|"backlog đầy"| X["timeout hoặc refused"]
  E -->|"thread bận hết"| W["request xếp hàng"]
```

**3 ý phải nói:**

1. Request thứ 201 chờ, không bị từ chối.
2. Kết nối rảnh không chiếm thread.
3. Giới hạn thật thường là pool DB.

## 1. Kết nối thứ 9.000 vượt cả `maxConnections` lẫn `acceptCount`

```text
client → hàng chờ OS (acceptCount=100)
       → kết nối mở (maxConnections=8192)
       → thread xử lý (maxThreads=200), còn lại xếp hàng
```

Giả sử 9.000 client cùng giữ kết nối. Tomcat nhận 8.192 kết nối đầu, khoảng 100 kết nối tiếp theo nằm ở hàng chờ của kernel. Kết nối thứ 9.000 không còn chỗ, nên client bị connect timeout hoặc từ chối, tuỳ hệ điều hành.

Request thứ 201 đã có kết nối, chỉ thiếu thread. Nó đứng trong hàng đợi của executor và client thấy latency tăng.

## 2. Kết nối keep-alive đang rảnh không chiếm thread

Mỗi kết nối tốn một socket và luôn tính vào `maxConnections`, kể cả lúc không gửi gì. Thread chỉ được cấp khi có request, trả response xong thì quay về pool.

Thread `Poller` theo dõi các kết nối rảnh và chỉ gọi worker khi có dữ liệu tới, nên 200 thread phục vụ được hàng nghìn kết nối.

## 3. Tính `maxThreads` bằng Little's Law trước khi tăng

Service nhận 1.000 request mỗi giây, mỗi request mất 100 ms, vậy trung bình cần 1.000 × 0,1 = 100 thread. Mức 200 là đủ.

Tăng `maxThreads` chỉ có ích khi thread chủ yếu chờ I/O và phía sau còn chịu được. Pool DB có 20 connection thì 1.000 thread vẫn chỉ chạy được 20 câu SQL cùng lúc.

## Câu hỏi nối tiếp

- **Bật virtual thread thì sao?** Hết giới hạn 200 thread, request dồn xuống pool DB, cần semaphore để chặn bớt.
- **Vì sao health check fail khi thread đầy?** Nó cũng cần thread, nên tách sang port quản trị riêng.
- **Bẫy:** Suy ra 200 thread chỉ phục vụ được 200 người dùng là sai. Một thread xử lý hết request này tới request khác.
