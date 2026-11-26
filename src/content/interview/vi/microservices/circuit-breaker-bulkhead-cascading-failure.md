---
title: "Circuit breaker và bulkhead hoạt động thế nào để chặn sự cố dây chuyền?"
level: mid
access: pro
order: 80
tags: [resilience, circuit-breaker, bulkhead, resilience4j]
posts: [timeout-retry-va-circuit-breaker]
related: [timeout-retry-backoff-jitter, api-gateway-spring-cloud-gateway, sync-vs-async-service-communication]
---

## Trả lời ngắn

Circuit breaker có ba trạng thái: CLOSED đếm tỉ lệ lỗi và lời gọi chậm, OPEN từ chối ngay khi vượt ngưỡng để fail fast và cho bên kia hồi phục, HALF_OPEN cho vài lời gọi thử để quyết định đóng lại hay mở tiếp. Bulkhead giới hạn số lời gọi đồng thời tới từng dependency để một nhà cung cấp chậm chỉ chiếm phần của nó. Kết hợp với timeout, retry một tầng và fallback để chặn cascading failure.

## Giải thích sâu

```java
CircuitBreakerConfig cb = CircuitBreakerConfig.custom()
    .slidingWindowSize(50)
    .failureRateThreshold(50)
    .slowCallDurationThreshold(Duration.ofSeconds(2))
    .slowCallRateThreshold(50)
    .waitDurationInOpenState(Duration.ofSeconds(30))
    .permittedNumberOfCallsInHalfOpenState(5)
    .build();
BulkheadConfig bh = BulkheadConfig.custom().maxConcurrentCalls(20).build();
```

Tính cả lời gọi chậm quan trọng: dependency chậm 10 lần thường không trả lỗi, nó chỉ giữ tài nguyên.

### Bulkhead với virtual thread

Vẫn cần. Virtual thread làm thread rẻ, nhưng connection pool HTTP, bộ nhớ cho request đang chờ, quota và sức chịu của bên thứ ba vẫn hữu hạn. Dạng semaphore thường đủ, không cần thread pool riêng.

### Một nhà cung cấp chậm 10 lần làm sập cả hệ thống

Chuỗi thường gặp: timeout quá dài → thread và connection bị giữ → retry nhiều tầng nhân tải → request người dùng xếp hàng → health check cũng chậm → instance bị restart → tải dồn sang instance còn lại. Sửa:
- Timeout theo p99 và deadline tổng.
- Retry một tầng, có jitter và retry budget.
- Circuit breaker tính cả slow call; bulkhead riêng cho nhà cung cấp đó.
- Fallback theo nghiệp vụ (cache cũ, "đang xử lý", tắt tính năng phụ).
- Health check liveness không phụ thuộc dependency bên ngoài.

## Mẹo trả lời / Câu hỏi nối tiếp

- Hỏi tiếp: "Fallback trả gì?" → tuỳ nghiệp vụ; với thanh toán không được giả thành công, trả "đang xử lý" và đối soát sau.
- Thứ tự decorator Resilience4j: Retry bọc ngoài CircuitBreaker, để mỗi lần retry đều được breaker đếm.
- Ý Senior: theo dõi metric trạng thái breaker và cảnh báo khi OPEN; breaker mở là triệu chứng, không phải nguyên nhân.
- **Hiểu lầm thường gặp:** liveness probe kiểm luôn DB và dịch vụ ngoài. Dependency chậm khiến Kubernetes restart hàng loạt pod khoẻ.
