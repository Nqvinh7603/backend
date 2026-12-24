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
  wrong:
    - "Retry ở nhiều tầng nhân số lời gọi lên, mỗi lời gọi lại giữ thread thêm 30 giây, nên càng nghẽn."
    - "2.000 thread rồi cũng bị lời gọi 30 giây giữ hết, chỉ muộn hơn một chút, lại tốn thêm bộ nhớ."
    - "Restart pod không làm nhà cung cấp SMS nhanh lên. Pod chỉ restart liên tục và kéo cả API thanh toán xuống."
---

## Trả lời ngắn

**Circuit breaker** thấy dependency lỗi hoặc chậm thì **mở**, từ chối ngay. **Bulkhead** giới hạn số lời gọi đồng thời tới **từng** dependency. Hai thứ này chặn **lỗi dây chuyền**.

```mermaid
flowchart TD
  C["CLOSED: đếm lỗi, chậm"] -->|"vượt ngưỡng"| O["OPEN: từ chối ngay"]
  O -->|"hết waitDuration"| H["HALF_OPEN: vài lời gọi thử"]
  H -->|"thử thành công"| C
  H -->|"thử vẫn lỗi"| O
```

**3 ý phải nói:**

1. Breaker đếm cả lỗi lẫn lời gọi chậm.
2. Bulkhead riêng cho từng dependency.
3. Thêm timeout, retry một tầng, fallback.

## 1. Một nhà cung cấp chậm làm sập cả hệ thống thế nào?

Giống tàu chia khoang kín: thủng một khoang thì chỉ khoang đó ngập. Không chia khoang thì nước tràn khắp tàu.

```text
SMS chậm 30 giây → thread bị giữ hết → API thanh toán cũng treo
→ health check chậm → pod bị restart → tải dồn sang pod còn lại
```

Tăng thread pool chỉ trì hoãn: thread mới cũng bị giữ hết.

## 2. Cấu hình Resilience4j trông thế nào?

```java
CircuitBreakerConfig cb = CircuitBreakerConfig.custom()
    .failureRateThreshold(50)
    .slowCallDurationThreshold(Duration.ofSeconds(2)).slowCallRateThreshold(50)
    .waitDurationInOpenState(Duration.ofSeconds(30)).build();
BulkheadConfig bh = BulkheadConfig.custom().maxConcurrentCalls(20).build();
```

Dependency chậm thường không trả lỗi, nó chỉ **giữ tài nguyên**; vì vậy phải đếm cả lời gọi chậm.

## 3. Còn cần gì nữa?

- **Timeout** theo p99, **retry một tầng** có jitter.
- **Fallback theo nghiệp vụ**: cache cũ, "đang xử lý"; thanh toán không được giả thành công.
- Có virtual thread vẫn cần bulkhead: connection pool và quota bên thứ ba vẫn có hạn.

## Câu hỏi nối tiếp

- **Thứ tự decorator?** Retry bọc ngoài CircuitBreaker, để mỗi lần thử đều được breaker đếm.
- **Spring Framework 7 có circuit breaker sẵn?** Có `@Retryable`, `@ConcurrencyLimit`, nhưng không có breaker; vẫn dùng Resilience4j.
- **Bẫy:** "Liveness probe kiểm luôn DB và dịch vụ ngoài." Dependency chậm khiến Kubernetes restart hàng loạt pod khoẻ.
