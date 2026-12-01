---
title: "Request đi qua chuỗi 4 service gọi đồng bộ, bạn thiết kế timeout thế nào để một dependency chậm không kéo sập cả hệ thống?"
level: senior
access: pro
order: 430
subtopic: failure-handling
tags: [timeout, resilience, microservices]
posts: [giao-tiep-dong-bo-rest-grpc-http2, web-va-rest-api]
related: [what-happens-when-calling-https-url, server-overload-502-503-504, idempotency-key-rest-api, timeout-retry-backoff-jitter]
quiz:
  question: "Chuỗi 4 service gọi đồng bộ, mỗi tầng thử tối đa 3 lần khi lỗi. Service đáy chậm thì bị gọi tối đa bao nhiêu lần cho một request?"
  options:
    - "12 lần"
    - "81 lần"
    - "4 lần"
    - "3 lần"
  answer: 1
  why: "Retry nhân lên qua từng tầng: 3 × 3 × 3 × 3 = 81, không phải cộng lại thành 12. Vì vậy chỉ retry ở đúng một tầng, có backoff và jitter."
---

## Trả lời ngắn

Đặt **deadline tổng ở biên** (ví dụ 2s) và **truyền xuống chuỗi** để mỗi tầng chỉ dùng phần thời gian còn lại; **timeout tầng trong luôn ngắn hơn tầng ngoài**. Dependency chậm nguy hiểm vì **giữ thread và connection**, làm service ngừng phục vụ cả request không liên quan.

```mermaid
flowchart TD
  G["gateway 2s"] -->|"1,8s"| A["service A"]
  A -->|"1,2s"| B["service B"]
  B -->|"800ms"| C["service C"]
  C -.->|"đối tác chậm"| X["thread bị giữ, pool cạn"]
  X --> P["bulkhead, circuit breaker,<br/>fallback"]
```

**3 ý phải nói:**

1. Ngân sách từ ngoài vào, **truyền deadline** (gRPC có sẵn, HTTP qua header); connect timeout ngắn, **read timeout theo p99**.
2. Cách ly bằng **bulkhead** (pool riêng), **circuit breaker** để fail fast, **fallback** trả dữ liệu cache.
3. **Retry ở đúng một tầng**, có backoff và jitter: 4 tầng mỗi tầng retry 3 lần là **81 lần** gọi xuống đáy.

## 1. Vì sao một API đối tác chậm làm sập service?

Tomcat có **200 thread**. API đối tác từ 100ms lên 30s; 50 request/giây gọi nó → sau **4 giây** cả 200 thread đều chờ. Health check và mọi endpoint khác xếp hàng, LB đánh dấu instance chết: **lỗi lan ngược** (cascading failure).

## 2. Thiết kế timeout thế nào?

- **Ngân sách từ ngoài vào**: gateway 2s → A 1,8s → B 1,2s → C 800ms. Tầng trong dài hơn tầng ngoài thì vẫn làm việc vô ích sau khi client đã bỏ đi.
- **Truyền deadline**: gRPC có sẵn; HTTP thì truyền header (ví dụ `X-Request-Deadline`) và tính thời gian còn lại.
- **Connect timeout** ngắn (~500ms); **read timeout** theo p99 của dependency cộng biên.
- **Retry ở một tầng**: 4 tầng, mỗi tầng retry 3 lần → **3⁴ = 81 lần** gọi xuống đáy (retry storm). Cách retry đúng (backoff, jitter, retry budget) ở câu [Timeout, retry, backoff và jitter](/interview/microservices/timeout-retry-backoff-jitter/).

## 3. Cách ly lỗi bằng Resilience4j?

```java
@CircuitBreaker(name = "partner", fallbackMethod = "cachedRates")
@Bulkhead(name = "partner", type = Bulkhead.Type.SEMAPHORE)   // tối đa 20 lời gọi đồng thời
@TimeLimiter(name = "partner")
CompletableFuture<Rates> rates() { return partnerClient.fetchRates(); }
```

- **Bulkhead**: giới hạn số lời gọi đồng thời tới partner, chỉ tính năng đó lỗi.
- **Circuit breaker**: mở khi tỉ lệ lỗi/chậm vượt ngưỡng, fail fast.
- **Fallback**: trả dữ liệu cache hoặc trạng thái suy giảm.

## Câu hỏi nối tiếp

- **Virtual threads (Java 21+) có giải quyết?** Giảm chi phí thread, nhưng connection pool, bộ nhớ và dependency vẫn cạn; vẫn cần timeout và bulkhead.
- **Có cách tránh gọi đồng bộ?** Dùng async/event cho bước không cần kết quả ngay.
- **Metric cần có?** Latency p99 theo dependency, trạng thái circuit breaker, pool đang dùng.
- **Bẫy:** "Đặt timeout dài cho chắc." Timeout dài chính là thứ biến dependency chậm thành sự cố toàn hệ thống.
