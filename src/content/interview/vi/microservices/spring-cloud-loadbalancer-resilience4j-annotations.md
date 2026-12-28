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

Spring Cloud LoadBalancer chọn instance ngay phía client, mặc định round-robin. Resilience4j bọc lời gọi bằng annotation để thử lại, ngắt mạch và giới hạn tải.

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

## 1. `@LoadBalanced` đổi tên service thành địa chỉ instance

Service đặt hàng gọi `http://inventory/stock/1`, trong khi không có máy nào tên `inventory` trong DNS. Bean dưới đây làm cho lời gọi đó chạy được:

```java
@Bean
@LoadBalanced
WebClient.Builder webClientBuilder() {
    return WebClient.builder();
}
```

Trước khi gửi, LoadBalancer lấy danh sách instance của `inventory` từ service discovery, chọn một cái rồi thay tên bằng địa chỉ thật. Request đi thẳng tới instance đó, không qua máy chia tải nào ở giữa.

## 2. Đặt fallback ở `@Retry` để các lần thử lại được chạy

```java
@CircuitBreaker(name = "inventory")
@Retry(name = "inventory", fallbackMethod = "fallback")
public Stock getStock(String sku) {
    return client.getStock(sku);
}

public Stock fallback(String sku, Throwable ex) {
    return Stock.unknown(sku);
}
```

Mặc định Retry nằm ngoài CircuitBreaker, dù bạn viết annotation nào trước. Mỗi lần thử lại vì thế đều đi qua circuit breaker và được tính vào tỉ lệ lỗi.

Fallback chạy khi đã hết lượt thử. Nếu đặt nó ở `@CircuitBreaker`, lỗi đầu tiên đã bị đổi thành `Stock.unknown`, Retry thấy thành công nên không thử lại nữa.

Ngưỡng lỗi, số lần thử và thời gian chờ đặt trong `application.yml` theo `name`.

## Câu hỏi nối tiếp

- **Đổi thuật toán load balancing được không?** Được, có sẵn `RandomLoadBalancer` bên cạnh round-robin.
- **Retry mọi lỗi được không?** Không. Chỉ retry lời gọi idempotent và lỗi tạm thời.
- **Bẫy:** Các annotation này chạy bằng AOP. Gọi `this.getStock(...)` từ chính class đó thì không có retry hay circuit breaker, mà cũng không có cảnh báo nào.
