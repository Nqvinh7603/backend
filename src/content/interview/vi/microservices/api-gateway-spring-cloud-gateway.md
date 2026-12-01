---
title: "API gateway làm những việc gì? Route, predicate, filter trong Spring Cloud Gateway là gì?"
level: mid
access: pro
order: 230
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
---

## Trả lời ngắn

**API gateway** là **cửa vào duy nhất** cho client: định tuyến, xác thực token, rate limit, CORS rồi chuyển request tới đúng service, **không chứa logic nghiệp vụ**. Trong Spring Cloud Gateway mỗi **route** = `id` + `uri` + **predicate** + **filter**.

```mermaid
flowchart TD
  C["Client"] --> P["Predicate khớp route?"]
  P -->|"không"| N["404"]
  P -->|"khớp"| F["Filter: auth, rate limit"]
  F -->|"uri lb://order-service"| S["order-service"]
```

**3 ý phải nói:**

1. Gateway lo việc chung: **định tuyến, xác thực, rate limit, CORS**; **không nghiệp vụ**, service phía sau vẫn tự kiểm quyền.
2. Route = **id + uri + predicate + filter**; từ Spring Cloud **2025.0** cấu hình nằm dưới `spring.cloud.gateway.server.webflux` / `.webmvc`.
3. Gateway thỉnh thoảng **treo toàn bộ** thường do **code chặn trên event loop** (JDBC, `block()`) ở bản WebFlux.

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

## Câu hỏi nối tiếp

- **Gateway có thành single point of failure không?** Chạy nhiều instance sau load balancer, giữ stateless.
- **Xác thực ở gateway thì service khỏi kiểm?** Không: service vẫn kiểm quyền (defense in depth, zero trust).
- **Bẫy:** "Đặt orchestration nghiệp vụ trong gateway cho tiện." Nó sẽ thành monolith mới mà đội nào cũng phải sửa.

::::deep[Pattern BFF (Backend for Frontend)]
Khi web, mobile và đối tác cần dữ liệu khác nhau, thay vì một gateway phình to với đủ loại gộp response, mỗi loại client có **một gateway mỏng riêng** do đội frontend tương ứng sở hữu. BFF được gộp vài lời gọi và cắt bớt field cho đúng màn hình, nhưng vẫn không chứa luật nghiệp vụ; luật nằm ở service phía sau.
::::

::::deep[Ba nhóm việc của gateway và cái giá phải trả]
| Nhóm | Việc cụ thể |
|---|---|
| Bảo vệ | Xác thực token (JWT, API key), rate limit theo IP/user, CORS, chặn body quá lớn |
| Định tuyến và biến đổi | Route theo path/host, gắn header `X-User-Id` sau khi xác thực, gRPC-JSON transcoding, gộp vài response (BFF) |
| Vận hành | Access log và metric chung, gắn trace id, cache response đọc nhiều, circuit breaker tới service đích |

Không có gateway thì client phải biết địa chỉ từng service, và mỗi service tự làm lại xác thực, CORS, rate limit theo kiểu riêng.

Cái giá: thêm **một hop** (thường dưới 1–2 ms), thêm **một thành phần phải scale và trực**, và nếu chỉ chạy một instance thì nó là **single point of failure**. Phân quyền chi tiết ("user này sửa được đơn này không") vẫn ở service, vì chỉ service hiểu dữ liệu.
::::
