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

**`maxThreads` (200)** là số request **xử lý cùng lúc**, **`maxConnections` (8.192)** là số **kết nối được giữ**. Request thứ 201 **chờ thread**; vượt kết nối thì vào hàng chờ OS.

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

## 1. Đường đi của một kết nối?

Giống quán cà phê: có ghế (kết nối) và nhân viên pha chế (thread). Khách ngồi chơi không gọi món thì không tốn nhân viên.

```text
client → hàng chờ OS (acceptCount=100)
       → kết nối mở (maxConnections=8192)
       → thread xử lý (maxThreads=200), còn lại xếp hàng
```

## 2. Kết nối và thread khác nhau ở đâu?

| | Kết nối | Request đang xử lý |
|---|---|---|
| Tốn | Một socket | Một thread |
| Giới hạn | `maxConnections` | `maxThreads` |
| Keep-alive đang rảnh | Vẫn tính | Không chiếm thread |

## 3. Tăng `maxThreads` có giải quyết?

Chỉ khi thread chủ yếu **chờ I/O** và **phía sau chịu được**. Pool DB chỉ 20 connection thì 1.000 thread cũng đứng chờ. Ước lượng bằng **Little's Law**: 1.000 request/giây × 100 ms ≈ **100 thread**.

## Câu hỏi nối tiếp

- **Virtual thread thì sao?** Hết giới hạn 200 thread, bottleneck dời sang pool DB; cần semaphore.
- **Vì sao health check fail khi thread đầy?** Health check cũng cần thread; tách port quản trị riêng.
- **Bẫy:** "200 thread nghĩa là tối đa 200 người dùng." Một thread phục vụ nhiều request nối tiếp.
