---
title: "Tomcat mặc định 200 thread: request thứ 201 và kết nối thứ 9.000 gặp chuyện gì?"
level: senior
access: pro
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
---

## Trả lời ngắn

**`maxThreads` (200)** là số request **xử lý đồng thời**, **`maxConnections` (8.192)** là số **kết nối TCP được giữ**. Request thứ 201 **xếp hàng chờ thread**; kết nối vượt 8.192 nằm trong **backlog kernel** (`acceptCount` 100), backlog đầy thì timeout, nên kết nối thứ 9.000 nhiều khả năng timeout.

```mermaid
flowchart TD
  C["client"] --> Q["kernel backlog<br/>acceptCount 100"]
  Q --> A["Acceptor + Poller<br/>maxConnections 8192"]
  A --> E["Executor<br/>maxThreads 200"]
  Q -->|"backlog đầy"| X["timeout hoặc refused"]
  E -->|"thread bận hết"| W["request xếp hàng"]
```

**3 ý phải nói:**

1. **Request thứ 201 không bị từ chối**: nó chờ thread rảnh, latency tăng; keep-alive nhàn rỗi tính vào kết nối nhưng **không chiếm thread**.
2. Vượt `maxConnections` → **backlog kernel**; backlog đầy thì client **timeout hoặc connection refused**.
3. Tính thread bằng **Little's Law** (1.000 req/s × 100 ms ≈ 100); **downstream** như DB pool mới là giới hạn thật, kể cả với virtual thread.

## 1. Đường đi của một kết nối?

```text
client ──► kernel accept queue (acceptCount=100, bị chặn bởi somaxconn)
        ──► Acceptor: tối đa maxConnections=8192 socket mở
        ──► Poller (epoll): socket nào có dữ liệu
        ──► Executor: maxThreads=200 xử lý request, còn lại xếp hàng
```

Spring Boot: `server.tomcat.threads.max`, `server.tomcat.max-connections`, `server.tomcat.accept-count`.

## 2. Kết nối và thread khác nhau ở đâu?

| Tiêu chí | Kết nối | Request đang xử lý |
|---|---|---|
| Tốn | fd, bộ nhớ socket | một thread |
| Giới hạn | `maxConnections` | `maxThreads` |
| Kết nối keep-alive nhàn rỗi | vẫn tính | không chiếm thread |

Đó là lợi ích của NIO so với mô hình một thread mỗi kết nối.

## 3. Tăng `maxThreads` có giải quyết được không?

Chỉ khi thread chủ yếu **chờ I/O** và **downstream chịu được**. DB pool chỉ có 20 connection thì 1.000 thread cũng chỉ đứng chờ ở `getConnection`.

- **Little's Law**: concurrency = throughput × latency. 1.000 req/s × 100 ms ≈ **100 thread**.
- **Timeout cho downstream** để thread không bị giữ vô hạn.
- **Theo dõi** `tomcat.threads.busy` và độ dài hàng đợi.

## 4. Với virtual thread thì sao?

Spring Boot 3.2+ với `spring.threads.virtual.enabled=true`: mỗi request chạy trên một virtual thread, **giới hạn 200 thread hết là nút thắt**. Nút thắt chuyển sang tài nguyên thật: connection pool, rate limit downstream, CPU. Cần **semaphore hoặc bulkhead** để không đè sập DB.

## Câu hỏi nối tiếp

- **Vì sao health check fail khi thread đầy?** Health check cũng cần thread; cân nhắc port management riêng.
- **Load balancer nên cấu hình gì?** Timeout và retry có giới hạn, tránh khuếch đại tải khi server đã quá tải.
- **Bẫy:** "200 thread nghĩa là tối đa 200 người dùng." Một thread phục vụ nhiều request nối tiếp, và kết nối nhàn rỗi không chiếm thread.
