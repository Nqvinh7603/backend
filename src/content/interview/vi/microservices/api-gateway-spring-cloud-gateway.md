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

**API gateway** là cửa vào duy nhất cho client: **định tuyến**, **xác thực token**, rate limit, CORS, chuyển phiên bản API, đôi khi gộp response. Trong Spring Cloud Gateway, một **route** gồm `id`, đích `uri` (có thể `lb://ten-service`), **predicate** quyết định request nào khớp, và **filter** sửa request/response. **Không đặt logic nghiệp vụ** trong gateway.

## 1. Một route trông thế nào?

```yaml
spring.cloud.gateway.server.webflux.routes:
  - id: orders
    uri: lb://order-service           # qua service discovery
    predicates: [ Path=/api/orders/** ]
    filters:
      - StripPrefix=1                  # /api/orders/1 → /orders/1
      - name: Retry
        args: { retries: 2, methods: GET }
```

- **Predicate**: Path, Host, Method, Header, Query, thời gian.
- **Filter**: StripPrefix, AddRequestHeader, TokenRelay, RequestRateLimiter (Redis), Retry, CircuitBreaker.

## 2. Phiên bản hiện tại khác gì?

- Từ Spring Cloud **2025.0**, cấu hình nằm dưới `spring.cloud.gateway.server.webflux.*` hoặc `.webmvc.*`.
- Starter: `spring-cloud-starter-gateway-server-webflux` / `-webmvc`; train **2025.1** đã gỡ artifact cũ.
- Hai bản: **WebFlux** (Netty, event loop) và **Server MVC** (servlet, chạy tốt với virtual thread).

## 3. Gateway thỉnh thoảng treo toàn bộ vài giây?

- Nghi đầu tiên: **code chặn chạy trên event loop** của bản WebFlux: filter tự viết gọi JDBC, `RestTemplate`, đọc file, `block()`.
- Vài request như vậy đã chiếm hết thread `reactor-http-nio-*`, mọi route đứng.
- Kiểm: **thread dump**, hoặc **BlockHound** trong test.
- Sửa: dùng API reactive, đẩy việc chặn sang `Schedulers.boundedElastic()`, hoặc chuyển sang Gateway Server MVC; kiểm thêm timeout tới service đích và pool kết nối HTTP client.

## Tóm tắt

- Gateway: định tuyến, xác thực, rate limit, CORS; không nghiệp vụ.
- Route = id + uri + predicate + filter.
- Spring Cloud 2025.x: `server.webflux` / `server.webmvc`.
- Treo toàn bộ thường do code chặn trên event loop.

## Câu hỏi nối tiếp

- **Gateway có thành single point of failure không?** Chạy nhiều instance sau load balancer, giữ stateless.
- **Xác thực ở gateway thì service khỏi kiểm?** Không: service vẫn kiểm quyền (defense in depth, zero trust).
- **Bẫy:** "Đặt orchestration nghiệp vụ trong gateway cho tiện." Nó sẽ thành monolith mới mà đội nào cũng phải sửa.

::::deep[Pattern BFF (Backend for Frontend)]
Khi web, mobile và đối tác cần dữ liệu khác nhau, thay vì một gateway phình to với đủ loại gộp response, mỗi loại client có **một gateway mỏng riêng** do đội frontend tương ứng sở hữu. BFF được gộp vài lời gọi và cắt bớt field cho đúng màn hình, nhưng vẫn không chứa luật nghiệp vụ; luật nằm ở service phía sau.
::::
