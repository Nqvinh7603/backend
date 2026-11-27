---
title: "API gateway làm những việc gì? Route, predicate, filter trong Spring Cloud Gateway là gì?"
level: mid
access: pro
order: 50
tags: [api-gateway, spring-cloud-gateway, webflux]
posts: [microservices-ranh-gioi-service, spring-cloud-config-discovery-gateway]
related: [service-discovery-eureka-vs-kubernetes, spring-cloud-config-runtime-refresh, circuit-breaker-bulkhead-cascading-failure]
---

## Trả lời ngắn

API gateway là cửa vào duy nhất cho client: định tuyến tới service, xác thực token, rate limit, CORS, chuyển phiên bản API, đôi khi gộp response. Trong Spring Cloud Gateway, một route gồm `id`, đích `uri` (có thể `lb://ten-service`), danh sách predicate quyết định request nào khớp, và filter sửa request/response hoặc thêm hành vi. Không đặt logic nghiệp vụ trong gateway.

## Giải thích sâu

```yaml
spring:
  cloud:
    gateway:
      server:
        webflux:
          routes:
            - id: orders
              uri: lb://order-service
              predicates:
                - Path=/api/orders/**
              filters:
                - StripPrefix=1
                - name: Retry
                  args: { retries: 2, methods: GET }
```

- **Predicate**: Path, Host, Method, Header, Query, thời gian.
- **Filter**: StripPrefix, AddRequestHeader, TokenRelay, RequestRateLimiter (Redis), Retry, CircuitBreaker.
- Từ Spring Cloud 2025.0 cấu hình nằm dưới `spring.cloud.gateway.server.webflux.*` hoặc `.webmvc.*`; starter là `spring-cloud-starter-gateway-server-webflux` / `-webmvc` (train 2025.1 đã gỡ artifact cũ).

Gateway có hai bản: WebFlux (Netty, event loop) và Server MVC (servlet, chạy tốt với virtual thread).

### Gateway thỉnh thoảng treo toàn bộ vài giây

Nghi đầu tiên: code chặn chạy trên event loop của bản WebFlux, ví dụ filter tự viết gọi JDBC, `RestTemplate`, đọc file hoặc `block()`. Chỉ vài request như vậy đã chiếm hết thread `reactor-http-nio-*` và mọi route đứng. Kiểm bằng thread dump hoặc BlockHound trong test. Sửa: dùng API reactive, đẩy việc chặn sang `Schedulers.boundedElastic()`, hoặc chuyển sang Gateway Server MVC; kiểm thêm timeout tới service đích và pool kết nối HTTP client.

## Mẹo trả lời / Câu hỏi nối tiếp

- Hỏi tiếp: "Gateway có thành single point of failure không?" → chạy nhiều instance sau load balancer, giữ stateless.
- Nhắc pattern BFF (Backend for Frontend): mỗi loại client một gateway mỏng.
- Ý Senior: xác thực token ở gateway nhưng service vẫn kiểm quyền (defense in depth, zero trust).
- **Hiểu lầm thường gặp:** đặt orchestration nghiệp vụ trong gateway cho tiện. Nó sẽ thành monolith mới mà đội nào cũng phải sửa.
