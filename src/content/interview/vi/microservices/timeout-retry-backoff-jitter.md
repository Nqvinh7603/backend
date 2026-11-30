---
title: "Vì sao mọi lời gọi ra ngoài cần timeout, và retry với backoff, jitter thế nào cho đúng?"
level: junior
access: free
order: 310
subtopic: resilience
tags: [resilience, timeout, retry]
posts: [timeout-retry-va-circuit-breaker]
related: [circuit-breaker-bulkhead-cascading-failure, idempotency-key-external-call-timeout, idempotency-distributed-systems, timeout-budget-sync-service-calls]
---

## Trả lời ngắn

**Không có timeout**, một dependency treo sẽ giữ thread mãi; pool có hạn (**Tomcat mặc định 200**) nên vài phút sau cả API không liên quan cũng chết. Chỉ retry **lỗi thoáng qua** (timeout, lỗi kết nối, 429, 502, 503, 504), **không retry lỗi do request** (400, 401, 403, 404, 422). Retry dùng **exponential backoff có giới hạn trên và jitter** để client không cùng dội lại một lúc.

## 1. Đặt timeout thế nào?

- **Connect timeout ngắn** (1–2 giây): không kết nối được thì thường không bao giờ được.
- **Read timeout** theo p99 của bên kia cộng biên, không phải 30–60 giây mặc định.
- **Deadline tổng** cho cả các lần retry, để người dùng không chờ 3 × timeout. Chia ngân sách thời gian qua cả chuỗi service ở câu [Thiết kế timeout cho chuỗi service đồng bộ](/interview/web-api/timeout-budget-sync-service-calls/).

## 2. Lỗi nào retry, lỗi nào không?

| Retry | Không retry |
|---|---|
| Timeout, lỗi kết nối | 400, 401, 403, 404, 422 |
| 429 (tôn trọng `Retry-After`) | Lỗi validate, lỗi nghiệp vụ |
| 502, 503, 504 | Ghi không idempotent |

Lỗi do request gửi lại y nguyên vẫn sai. Thao tác ghi chỉ retry khi **chắc idempotent** (thường nhờ idempotency key).

## 3. Backoff và jitter

```java
long cap = 10_000, base = 100;
long exp = Math.min(cap, base * (1L << attempt));            // 100, 200, 400… tối đa 10 s
long sleep = ThreadLocalRandom.current().nextLong(exp + 1);  // full jitter: 0..exp
```

- **Backoff** cho bên kia thời gian hồi phục.
- Không có **jitter**, hàng nghìn client lỗi cùng lúc sẽ retry cùng lúc (**thundering herd**).
- **Full jitter** (ngẫu nhiên từ 0 tới mức tối đa) trải tải đều nhất.

## 4. Retry ở bao nhiêu tầng?

- Nhiều tầng **nhân tải**: 3 tầng × 3 lần = **27 lời gọi** cho một request.
- Chỉ retry ở **một tầng**, gần lỗi nhất.
- Giới hạn bằng **retry budget**: ví dụ tối đa 10% lưu lượng là retry.

## Tóm tắt

- Luôn có timeout: connect ngắn, read theo p99, deadline tổng.
- Chỉ retry lỗi thoáng qua; ghi chỉ retry khi idempotent.
- Exponential backoff + full jitter.
- Một tầng retry, có retry budget.

## Câu hỏi nối tiếp

- **Timeout bao nhiêu là hợp lý?** Đo p99/p99.9 của dependency, đặt trên đó, xem lại khi SLA đổi.
- **Connect hay read timeout an toàn để retry hơn?** Connect: với read timeout bên kia có thể đã xử lý xong.
- **Xếp Retry, CircuitBreaker, TimeLimiter thế nào trong Resilience4j?** Mặc định của Spring Boot: `Retry(CircuitBreaker(RateLimiter(TimeLimiter(Bulkhead(call)))))`. Mỗi lần thử có timeout riêng và được breaker đếm; breaker mở thì đừng retry `CallNotPermittedException`.
- **`@TimeLimiter` dùng cho code đồng bộ được không?** Không, nó chỉ bọc `CompletableFuture`/kiểu reactive; lời gọi đồng bộ phải đặt timeout ở HTTP client.
- **Bẫy:** "Retry nhiều lần làm hệ thống bền hơn." Khi dependency quá tải, retry không giới hạn chính là thứ làm nó sập hẳn.

::::deep[Cấu hình trong Spring]
`RestClient`/`WebClient` không tự có timeout hợp lý: cấu hình ở HTTP client bên dưới (JDK `HttpClient` qua `JdkClientHttpRequestFactory`, Reactor Netty cho `WebClient`), gồm connect timeout và read/response timeout. Retry dùng Resilience4j `Retry` với `IntervalFunction.ofExponentialRandomBackoff(...)` để có backoff + jitter, và `retryOnException` chỉ cho các lỗi thoáng qua.
::::
