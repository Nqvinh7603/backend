---
title: "Request đi qua chuỗi 4 service gọi đồng bộ, bạn thiết kế timeout thế nào để một dependency chậm không kéo sập cả hệ thống?"
level: senior
access: pro
order: 210
tags: [timeout, resilience, microservices]
posts: [giao-tiep-dong-bo-rest-grpc-http2, web-va-rest-api]
related: [what-happens-when-calling-https-url, server-overload-502-503-504, idempotency-key-rest-api]
---

## Trả lời ngắn

Đặt deadline tổng ở biên (vd 2s) và truyền nó xuống chuỗi (deadline propagation) để mỗi tầng chỉ dùng phần thời gian còn lại; timeout tầng trong luôn ngắn hơn tầng ngoài. Dependency chậm nguy hiểm vì thread và connection bị giữ trong lúc chờ — thread pool cạn và service của bạn ngừng phục vụ cả những request không liên quan. Phòng bằng timeout ngắn dựa trên p99, bulkhead tách pool riêng, circuit breaker và fallback, retry có giới hạn chỉ ở một tầng.

## Giải thích sâu

### Vì sao một API bên thứ ba chậm làm sập service
Tomcat có 200 thread. API đối tác từ 100ms lên 30s; 50 request/giây gọi nó → sau 4 giây cả 200 thread đều đang chờ. Request health check và mọi endpoint khác xếp hàng, LB đánh dấu instance chết — lỗi lan ngược (cascading failure).

### Thiết kế timeout
- **Ngân sách từ ngoài vào**: gateway 2s → A 1.8s → B 1.2s → C 800ms. Không bao giờ để tầng trong timeout dài hơn tầng ngoài, nếu không tầng trong vẫn làm việc vô ích sau khi client đã bỏ đi.
- **Truyền deadline**: gRPC có sẵn deadline; với HTTP truyền header (vd `X-Request-Deadline`) và tính thời gian còn lại.
- **Connect timeout** ngắn (~500ms), **read timeout** theo p99 của dependency cộng biên.
- **Retry ở một tầng duy nhất**: 4 tầng mỗi tầng retry 3 lần → 3⁴ = 81 lần gọi xuống đáy (retry storm). Retry kèm exponential backoff + jitter, có retry budget, chỉ cho thao tác idempotent.

### Cách ly lỗi (Resilience4j)
```java
@CircuitBreaker(name = "partner", fallbackMethod = "cachedRates")
@Bulkhead(name = "partner", type = Bulkhead.Type.SEMAPHORE) // tối đa 20 lời gọi đồng thời
@TimeLimiter(name = "partner")
CompletableFuture<Rates> rates() { return partnerClient.fetchRates(); }
```
Bulkhead giới hạn số lời gọi đồng thời tới partner nên chỉ tính năng đó lỗi; circuit breaker mở khi tỷ lệ lỗi/chậm vượt ngưỡng để fail fast; fallback trả dữ liệu cache hoặc trạng thái suy giảm.

## Mẹo trả lời / Câu hỏi nối tiếp

- Hỏi tiếp: virtual threads (Java 21) có giải quyết không? Giảm chi phí thread, nhưng connection pool, bộ nhớ và dependency vẫn cạn — vẫn cần timeout và bulkhead.
- Senior: cân nhắc bỏ gọi đồng bộ — dùng async/event cho những bước không cần kết quả ngay.
- Metric cần có: latency p99 theo dependency, trạng thái circuit breaker, pool đang dùng.
- **Hiểu lầm thường gặp:** đặt timeout dài cho chắc. Timeout dài chính là thứ biến dependency chậm thành sự cố toàn hệ thống.
