---
title: "Spring Cloud LoadBalancer và các annotation Resilience4j (@CircuitBreaker, @Retry) dùng thế nào?"
level: mid
access: pro_only
order: 240
subtopic: communication
tier: extended
tags: [spring-cloud-loadbalancer, resilience4j, circuit-breaker]
posts: [timeout-retry-va-circuit-breaker]
related: [circuit-breaker-bulkhead-cascading-failure, timeout-retry-backoff-jitter, spring-cloud-openfeign-declarative-client]
quiz:
  question: "Một method gắn cả `@Retry` và `@CircuitBreaker` của Resilience4j, cấu hình mặc định. Hai aspect lồng nhau thế nào?"
  options:
    - "CircuitBreaker bọc ngoài Retry"
    - "Retry bọc ngoài CircuitBreaker: mỗi lần thử lại đều đi qua circuit breaker"
    - "Chỉ annotation khai báo trước được áp dụng"
    - "Hai aspect chạy song song trên hai thread"
  answer: 1
  why: "Thứ tự mặc định của Resilience4j là Retry ( CircuitBreaker ( RateLimiter ( TimeLimiter ( Bulkhead ( method ) ) ) ) ). Retry nằm ngoài cùng, nên mỗi lần thử lại là một lời gọi mới đi qua circuit breaker."
  wrong:
    - "Mặc định là ngược lại: Retry ở ngoài cùng, CircuitBreaker nằm bên trong."
    - "Cả hai annotation đều được áp dụng; thứ tự viết trên method không quyết định."
    - "Các aspect lồng vào nhau quanh cùng một lời gọi, không chạy song song."
---

## Trả lời ngắn

**Spring Cloud LoadBalancer** chọn instance ở phía client, mặc định round-robin. **Resilience4j** bọc lời gọi bằng annotation để chịu lỗi: thử lại, ngắt mạch, giới hạn tải.

| Annotation | Việc |
|---|---|
| `@Retry` | Thử lại khi lỗi |
| `@CircuitBreaker` | Ngừng gọi khi lỗi nhiều |
| `@TimeLimiter` | Giới hạn thời gian chờ |
| `@Bulkhead` | Giới hạn số lời gọi đồng thời |
| `@RateLimiter` | Giới hạn số lời gọi theo thời gian |

**3 ý phải nói:**

1. LoadBalancer chạy ngay trong client.
2. Mặc định Retry bọc ngoài CircuitBreaker.
3. Fallback cùng class, thêm tham số exception.

## 1. LoadBalancer dùng thế nào?

```java
@Bean
@LoadBalanced
WebClient.Builder webClientBuilder() {
    return WebClient.builder();
}
```

Gọi `http://inventory/stock/1`: tên `inventory` được đổi thành địa chỉ một instance lấy từ service discovery.

## 2. Annotation Resilience4j viết thế nào?

```java
@CircuitBreaker(name = "inventory", fallbackMethod = "fallback")
@Retry(name = "inventory")
public Stock getStock(String sku) {
    return client.getStock(sku);
}

public Stock fallback(String sku, Throwable ex) {
    return Stock.unknown(sku);
}
```

Ngưỡng lỗi, số lần thử và thời gian chờ đặt trong `application.yml` theo `name`.

## Câu hỏi nối tiếp

- **Đổi thuật toán load balancing được không?** Được, có sẵn `RandomLoadBalancer` bên cạnh round-robin.
- **Retry mọi lỗi được không?** Không. Chỉ retry lời gọi idempotent và lỗi tạm thời.
- **Bẫy:** các annotation này chạy bằng AOP. Gọi method từ chính class đó qua `this.` thì không có retry hay circuit breaker.
