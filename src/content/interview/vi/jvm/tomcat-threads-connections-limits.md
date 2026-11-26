---
title: "Tomcat mặc định 200 thread: request thứ 201 và kết nối thứ 9.000 gặp chuyện gì?"
level: senior
access: pro
order: 110
tags: [tomcat, thread-pool, connections, virtual-threads]
posts: [io-model-epoll-va-file-descriptor]
related: [io-models-blocking-epoll-virtual-threads, file-descriptor-too-many-open-files, java-high-cpu-hang-troubleshooting]
---

## Trả lời ngắn

Tomcat NIO connector tách hai giới hạn: `maxThreads` (mặc định 200) là số request được xử lý đồng thời, còn `maxConnections` (mặc định 8.192) là số kết nối TCP được giữ, do poller dùng epoll theo dõi. Request thứ 201 không bị từ chối: kết nối vẫn được nhận, request nằm trong hàng đợi của executor chờ thread rảnh, latency tăng. Kết nối thứ 8.193 trở đi không được Tomcat `accept` nữa mà nằm trong backlog của kernel (`acceptCount`, mặc định 100, bị chặn bởi `somaxconn`); khi backlog đầy, client gặp timeout hoặc connection refused. Vậy kết nối thứ 9.000 nhiều khả năng bị timeout khi kết nối.

## Giải thích sâu

```text
client ──► kernel accept queue (acceptCount=100)
        ──► Acceptor: tối đa maxConnections=8192 socket mở
        ──► Poller (epoll): socket nào có dữ liệu
        ──► Executor: maxThreads=200 xử lý request, còn lại xếp hàng
```

Spring Boot cấu hình qua `server.tomcat.threads.max`, `server.tomcat.max-connections`, `server.tomcat.accept-count`. Với keep-alive, nhiều kết nối nhàn rỗi chỉ tốn fd và bộ nhớ, không tốn thread, đó là lợi ích của NIO so với mô hình một thread mỗi kết nối.

### Chỉnh thế nào
- Tăng `maxThreads` chỉ có ích khi thread chủ yếu chờ I/O và downstream chịu được; nếu DB pool chỉ có 20 connection, 1.000 thread sẽ chỉ chờ ở `getConnection`.
- Tính bằng Little's Law: concurrency = throughput × latency. 1.000 req/s × 100 ms ≈ 100 thread cần dùng.
- Đặt timeout cho downstream để thread không bị giữ vô hạn; theo dõi `tomcat.threads.busy` và độ dài hàng đợi.

### Với virtual thread
Spring Boot 3.2+ với `spring.threads.virtual.enabled=true` cho Tomcat chạy mỗi request trên một virtual thread, nên giới hạn 200 thread không còn là nút thắt. Nút thắt chuyển sang tài nguyên thật: connection pool, rate limit downstream, CPU. Cần dùng semaphore hoặc bulkhead để không đè sập DB.

## Mẹo trả lời / Câu hỏi nối tiếp

- Ghi điểm: phân biệt rõ "kết nối" (fd, epoll) với "request đang xử lý" (thread).
- Nối tiếp: "Vì sao health check fail khi thread đầy?" → health check cũng cần thread; cân nhắc port management riêng.
- Load balancer nên có timeout và retry có giới hạn, tránh khuếch đại tải khi server đã quá tải.
- **Hiểu lầm thường gặp:** "200 thread nghĩa là tối đa 200 người dùng". Một thread phục vụ được nhiều request nối tiếp, và kết nối nhàn rỗi không chiếm thread.
