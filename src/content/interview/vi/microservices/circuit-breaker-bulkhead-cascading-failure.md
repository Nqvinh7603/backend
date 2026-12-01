---
title: "Circuit breaker và bulkhead hoạt động thế nào để chặn sự cố dây chuyền?"
level: mid
access: pro
order: 330
subtopic: resilience
tags: [resilience, circuit-breaker, bulkhead, resilience4j]
posts: [timeout-retry-va-circuit-breaker]
related: [timeout-retry-backoff-jitter, api-gateway-spring-cloud-gateway, sync-vs-async-service-communication]
quiz:
  question: "Nhà cung cấp SMS chậm 30 giây mỗi lời gọi và giữ hết thread, làm cả API thanh toán không liên quan cũng treo. Cơ chế nào giới hạn phần tài nguyên nó được dùng?"
  options:
    - "Retry ba lần ở mọi tầng để lời gọi chậm sớm thành công"
    - "Bulkhead riêng cho SMS: giới hạn số lời gọi đồng thời tới nó"
    - "Tăng thread pool lên 2.000 để lúc nào cũng còn thread trống"
    - "Liveness probe gọi tới SMS để Kubernetes restart pod"
  answer: 1
  why: "Bulkhead chia ngăn tài nguyên theo dependency, nên SMS chậm chỉ chiếm phần của nó. Tăng pool chỉ trì hoãn vì thread vẫn bị giữ hết, còn liveness phụ thuộc dependency ngoài chỉ làm pod restart vô ích."
---

## Trả lời ngắn

**Circuit breaker** thấy dependency lỗi hoặc chậm quá ngưỡng thì **mở**, từ chối ngay (**fail fast**) để bên kia kịp hồi phục; **bulkhead** giới hạn số lời gọi đồng thời tới từng dependency. Cùng timeout, retry một tầng và fallback, chúng chặn **cascading failure** (lỗi dây chuyền).

```mermaid
flowchart TD
  C["CLOSED: đếm lỗi, chậm"] -->|"vượt ngưỡng"| O["OPEN: từ chối ngay"]
  O -->|"hết waitDuration"| H["HALF_OPEN: vài lời gọi thử"]
  H -->|"thử thành công"| C
  H -->|"thử vẫn lỗi"| O
```

**3 ý phải nói:**

1. Breaker có ba trạng thái **CLOSED → OPEN → HALF_OPEN** và đếm cả **lỗi lẫn lời gọi chậm** (slow call).
2. **Bulkhead riêng từng dependency** để nhà cung cấp chậm chỉ chiếm phần của nó; **vẫn cần khi dùng virtual thread**.
3. Đi kèm **timeout theo p99**, **retry một tầng** có jitter, **fallback theo nghiệp vụ**; liveness probe không phụ thuộc dependency ngoài.

## 1. Cấu hình Resilience4j trông thế nào?

```java
CircuitBreakerConfig cb = CircuitBreakerConfig.custom()
    .slidingWindowSize(50).failureRateThreshold(50)
    .slowCallDurationThreshold(Duration.ofSeconds(2)).slowCallRateThreshold(50)
    .waitDurationInOpenState(Duration.ofSeconds(30))
    .permittedNumberOfCallsInHalfOpenState(5).build();
BulkheadConfig bh = BulkheadConfig.custom().maxConcurrentCalls(20).build();
```

**Tính cả lời gọi chậm**: dependency chậm 10 lần thường không trả lỗi, nó chỉ **giữ tài nguyên**.

## 2. Có virtual thread rồi còn cần bulkhead không?

- **Vẫn cần**: thread rẻ, nhưng connection pool HTTP, bộ nhớ cho request đang chờ, quota và sức chịu của bên thứ ba vẫn hữu hạn.
- Dạng **semaphore** thường đủ, không cần thread pool riêng.

## 3. Một nhà cung cấp chậm 10 lần làm sập cả hệ thống thế nào?

```text
timeout quá dài → thread, connection bị giữ → retry nhiều tầng nhân tải
→ request người dùng xếp hàng → health check cũng chậm
→ instance bị restart → tải dồn sang instance còn lại
```

## 4. Sửa chuỗi đó bằng gì?

- **Timeout** theo p99 và **deadline tổng**.
- **Retry một tầng**, có jitter và retry budget.
- Circuit breaker tính **slow call**; **bulkhead riêng** cho nhà cung cấp đó.
- **Fallback theo nghiệp vụ**: cache cũ, "đang xử lý", tắt tính năng phụ.
- **Liveness probe không phụ thuộc** dependency bên ngoài.

## Câu hỏi nối tiếp

- **Fallback trả gì?** Tuỳ nghiệp vụ; thanh toán không được giả thành công: trả "đang xử lý" và đối soát sau.
- **Thứ tự decorator?** Retry bọc ngoài CircuitBreaker, để mỗi lần retry đều được breaker đếm.
- **`minimumNumberOfCalls` để làm gì?** Không đánh giá tỉ lệ lỗi khi mới có 2–3 lời gọi; thiếu nó, một lỗi lẻ lúc ít traffic cũng làm breaker mở.
- **Spring Framework 7 có sẵn resilience chưa?** Có `@Retryable` và `@ConcurrencyLimit` (bật bằng `@EnableResilientMethods`), nhưng **không có circuit breaker**; vẫn cần Resilience4j cho breaker.
- **Bẫy:** "Liveness probe kiểm luôn DB và dịch vụ ngoài." Dependency chậm khiến Kubernetes restart hàng loạt pod khoẻ.

::::deep[Giám sát breaker]
Xuất metric trạng thái breaker (Resilience4j có sẵn cho Micrometer: `resilience4j_circuitbreaker_state`, tỉ lệ lỗi, tỉ lệ slow call) và **cảnh báo khi chuyển sang OPEN**. Breaker mở nghĩa là dependency đang có vấn đề: alert nên dẫn người trực tới dashboard của dependency đó, không chỉ dừng ở "breaker mở".
::::

::::deep[Ba trạng thái theo từng bước, và khi nào không cần breaker]
```text
CLOSED ──tỉ lệ lỗi/chậm ≥ ngưỡng──▶ OPEN ──hết waitDuration──▶ HALF_OPEN
  ▲                                  ▲                            │
  └──────── vài lời gọi thử thành công ─┴──── thử vẫn lỗi ───────────┘
```

- **CLOSED**: cho qua, đếm trong sliding window (theo số lời gọi hoặc theo thời gian).
- **OPEN**: ném `CallNotPermittedException` ngay, không gọi đi; fallback (nếu có) chạy ở đây.
- **HALF_OPEN**: chỉ cho `permittedNumberOfCallsInHalfOpenState` lời gọi đi qua để thăm dò.

Không cần breaker cho lời gọi trong cùng process, hoặc dependency mà lỗi của nó **phải** làm request thất bại và không có fallback nào hợp lý; khi đó timeout + fail nhanh là đủ.
::::
