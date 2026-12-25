---
title: "API gateway làm những việc gì? Route, predicate, filter trong Spring Cloud Gateway là gì?"
level: mid
access: pro
order: 250
subtopic: communication
tags: [api-gateway, spring-cloud-gateway, webflux]
posts: [microservices-ranh-gioi-service, spring-cloud-config-discovery-gateway]
related: [service-discovery-eureka-vs-kubernetes, spring-cloud-config-runtime-refresh, circuit-breaker-bulkhead-cascading-failure, api-gateway-vs-load-balancer]
quiz:
  question: "Spring Cloud Gateway bản WebFlux thỉnh thoảng treo toàn bộ vài giây, mọi route cùng đứng dù CPU thấp. Nguyên nhân nên nghi đầu tiên?"
  options:
    - "Một filter chạy code chặn như JDBC hay `block()` trên event loop"
    - "Thread pool Tomcat của gateway chỉ có 200 thread mặc định"
    - "Có quá nhiều route nên predicate so khớp quá chậm"
    - "Bật CORS làm mọi request phải chờ preflight xong"
  answer: 0
  why: "Bản WebFlux chạy trên vài thread event loop của Netty; một lời gọi chặn giữ thread đó và mọi route trên nó cùng đứng. Gateway này không chạy trên Tomcat nên tăng thread pool không liên quan."
  wrong:
    - "Bản WebFlux chạy trên Netty với vài thread event loop, không có thread pool Tomcat nào ở đây."
    - "So khớp predicate tốn CPU, nên nếu chậm vì nó thì CPU phải cao. Ở đây CPU thấp mà mọi thứ đứng yên."
    - "Preflight là request `OPTIONS` riêng do trình duyệt gửi cho lời gọi cross-origin. Nó không làm đứng các route khác."
---

## Trả lời ngắn

**API gateway** là **cửa vào duy nhất** cho client: routing, xác thực, rate limit, **không chứa nghiệp vụ**. Bản WebFlux **treo toàn bộ** thì nghi **code chặn trên event loop**.

```mermaid
flowchart TD
  C["Client"] --> P["Predicate khớp route?"]
  P -->|"không"| N["404"]
  P -->|"khớp"| F["Filter: auth, rate limit"]
  F -->|"uri lb://order-service"| S["order-service"]
```

**3 ý phải nói:**

1. Gateway không chứa nghiệp vụ.
2. Route = id, uri, predicate, filter.
3. Không chạy code chặn trên event loop.

## 1. Một route trông thế nào?

Giống lễ tân toà nhà: kiểm thẻ, chỉ đúng tầng, nhưng không làm việc của phòng nào.

```yaml
spring.cloud.gateway.server.webflux.routes:
  - id: orders
    uri: lb://order-service           # qua service discovery
    predicates: [ Path=/api/orders/** ]
    filters: [ StripPrefix=1 ]        # /api/orders/1 → /orders/1
```

- **Predicate** chọn route: Path, Host, Method, Header.
- **Filter** xử lý request: thêm header, rate limit, retry, circuit breaker.

Từ Spring Cloud 2025.0, cấu hình nằm dưới `spring.cloud.gateway.server.webflux` hoặc `.webmvc`.

## 2. Gateway thỉnh thoảng treo toàn bộ vài giây?

Bản WebFlux chạy trên **vài thread event loop** của Netty, không phải Tomcat.

- Filter tự viết gọi JDBC, `RestTemplate` hay `block()` giữ thread đó, mọi route trên nó cùng đứng.
- Kiểm bằng thread dump, hoặc BlockHound trong test.
- Sửa: dùng API reactive, đẩy việc chặn sang `Schedulers.boundedElastic()`, hoặc chuyển sang bản Server MVC.

## Câu hỏi nối tiếp

- **Gateway có thành điểm chết duy nhất?** Chạy nhiều instance sau load balancer, giữ stateless.
- **Xác thực ở gateway rồi thì service khỏi kiểm?** Không: service vẫn kiểm quyền với dữ liệu của nó.
- **Bẫy:** "Để logic nghiệp vụ trong gateway cho tiện." Nó sẽ thành monolith mới mà đội nào cũng phải sửa.
