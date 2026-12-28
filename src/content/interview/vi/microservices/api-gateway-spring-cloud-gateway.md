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

API gateway là cửa vào chung cho mọi client: định tuyến, xác thực, giới hạn tần suất, không chứa nghiệp vụ. Trong Spring Cloud Gateway, predicate chọn route, filter xử lý request trên đường đi.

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

## 1. Định tuyến request bằng predicate và filter

Client gọi `GET /api/orders/1` tới gateway. Gateway so đường dẫn với từng route, thấy khớp `/api/orders/**` nên chọn route `orders`, bỏ đoạn `/api` rồi chuyển `/orders/1` sang `order-service`.

```yaml
spring.cloud.gateway.server.webflux.routes:
  - id: orders
    uri: lb://order-service           # qua service discovery
    predicates: [ Path=/api/orders/** ]
    filters: [ StripPrefix=1 ]        # /api/orders/1 → /orders/1
```

Predicate cũng so được Host, Method hay Header. Filter thì thêm header, rate limit, retry, circuit breaker. Không route nào khớp thì client nhận 404.

Từ Spring Cloud 2025.0, cấu hình nằm dưới `spring.cloud.gateway.server.webflux` hoặc `.webmvc`, tuỳ bản bạn dùng.

## 2. Code chặn làm treo event loop của WebFlux

Dấu hiệu: CPU thấp, mọi route cùng đứng. Bản WebFlux chạy trên Netty với vài thread event loop, mỗi thread phục vụ rất nhiều request. Một filter tự viết gọi JDBC, `RestTemplate` hay `block()` sẽ giữ luôn thread đó, và mọi request đang nhờ nó phải đợi theo.

Lấy thread dump đúng lúc treo để xem thread event loop đang chờ ở đâu. Trong test thì BlockHound bắt được lời gọi chặn.

Cách sửa gọn nhất là đổi sang API reactive như `WebClient`. Thư viện chỉ có bản chặn thì đẩy sang `Schedulers.boundedElastic()`. Nếu phần lớn filter đều chặn, dùng bản Server MVC sẽ đơn giản hơn.

## Câu hỏi nối tiếp

- **Gateway chết thì cả hệ thống chết theo?** Có, nếu chỉ chạy một instance. Chạy vài instance sau load balancer và giữ chúng stateless.
- **Xác thực ở gateway rồi thì service khỏi kiểm?** Vẫn phải kiểm. Chỉ service giữ đơn hàng mới biết đơn số 1 có thuộc về người đang hỏi không.
- **Bẫy:** Nhét luật tính giá vào gateway cho tiện thì về sau đội nào đổi luật cũng phải sửa và deploy lại thứ mà mọi request đều đi qua.
