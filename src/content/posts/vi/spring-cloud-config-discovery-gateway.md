---
title: "Spring Cloud cho microservices: Config, Eureka, LoadBalancer, Gateway và circuit breaker"
description: "Các dự án Spring Cloud ở mức phỏng vấn, lab chạy thật trên Spring Cloud 2025.1 / Boot 4.0.5: Config Server và refresh, Eureka với heartbeat và self-preservation, client-side load balancing, Gateway (route, predicate, filter, retry), circuit breaker, và khi nào Kubernetes thay được Spring Cloud."
date: 2026-11-19
area: spring
level: senior
kind: concept
series: backend-advanced
tags: [spring-cloud, eureka, api-gateway, config-server, service-discovery]
---

Các mảnh Spring Cloud hay bị hỏi trong phỏng vấn backend Java, và chúng hỏng thế nào khi chạy thật: vì sao instance đã chết vẫn nhận request, khi nào bỏ Eureka để dùng Kubernetes. Có nên tách microservices: [ranh giới service](/posts/microservices-ranh-gioi-service); timeout, retry, circuit breaker: [bài riêng](/posts/timeout-retry-va-circuit-breaker).

:::summary
- Spring Cloud là **bộ dự án** trên Boot: Config, Eureka, LoadBalancer, Gateway, CircuitBreaker; release train 2025.1 đi với Boot 4.0.
- Eureka là **danh bạ**, không chuyển request; ưu tiên sẵn sàng hơn chính xác (AP), dữ liệu cũ hàng chục giây.
- Lab: `kill -9` một instance, 200 giây có **98/194** request lỗi vì Eureka vào **self-preservation**.
- Thêm `Retry=2` ở gateway: **40/40** thành công dù instance chết vẫn trong registry.
- Gateway chỉ làm việc chung (route, xác thực, rate limit); bản WebFlux không được gọi code chặn.
- Trên Kubernetes, DNS + Service + ConfigMap thường thay Eureka và Config Server; Gateway, circuit breaker vẫn hữu ích.

**Hình dung:** Eureka là danh bạ in lại mỗi 30 giây; LoadBalancer chọn số trong danh bạ; Gateway là lễ tân. Danh bạ có thể còn số người đã nghỉ việc, nên người gọi phải biết gọi số khác khi không ai nhấc máy.
:::

**Sơ đồ tóm tắt:**

```mermaid
flowchart LR
  C[Client] --> GW[Gateway: route, filter, retry]
  GW --> LB[LoadBalancer cache]
  LB -. lấy danh sách .-> EU[Eureka registry]
  LB --> O1[order :18091]
  LB --> O2[order :18092 đã chết?]
  O1 -. heartbeat 30s .-> EU
  CFG[Config Server + Git] -. cấu hình lúc khởi động .-> O1
  GW -. cấu hình .-> CFG
```

::::sheet
### Spring Cloud là gì
Tách thành nhiều service làm phát sinh việc monolith không cần. Mỗi việc là một dự án Spring Cloud, đi theo **release train** (2025.1 với Boot 4.0).

| Bài toán | Spring Cloud | Trên Kubernetes |
| --- | --- | --- |
| Cấu hình tập trung | Config Server | ConfigMap, Secret |
| Tìm instance sống | Eureka | Service + DNS |
| Cửa vào chung | Gateway | Ingress hoặc vẫn Gateway |

### Config Server
Đọc cấu hình từ Git, phục vụ theo `{application}/{profile}`. Service lấy cấu hình **lúc khởi động** qua `spring.config.import`; đổi lúc chạy cần refresh có chủ đích.

- `@RefreshScope` dựng lại bean khi `POST /actuator/refresh`
- DataSource, port, pool thread thường cần restart
- Mật khẩu: `{cipher}` hoặc tốt hơn là Vault
- Config Server sập lúc deploy thì instance mới không lên

### Eureka là danh bạ
Eureka **không chuyển request**: service tự đăng ký, gửi heartbeat 30 giây/lần; bên gọi cache danh sách. Nó ưu tiên sẵn sàng (**AP**), dữ liệu cũ hàng chục giây.

```mermaid
flowchart TD
  O["order-service"] -->|"heartbeat 30 s"| E["Eureka registry"]
  E -->|"tải mỗi 30 s"| L["LoadBalancer cache 35 s"]
  G["Gateway lb://order-service"] --> L
  L -->|"round robin"| O
```

### Instance chết và self-preservation
Lab: `kill -9` một instance, 200 giây sau **98/194** request lỗi. Heartbeat tụt dưới 85% nên Eureka vào **self-preservation**, không xoá instance chết.

```text
không retry: ok=96  fail=98
Retry=2:     ok=40  fail=0
```

### Gateway: route, predicate, filter
**Predicate** chọn route, chuỗi **filter** đổi đường dẫn, xác thực, rate limit, retry, rồi chuyển tới đích. Gateway chỉ làm việc chung, không chứa nghiệp vụ.

```text
uri=lb://order-service
predicates[0]=Path=/api/orders/**
filters[0]=StripPrefix=1
filters[1]=Retry=2
```

### Spring Cloud hay Kubernetes
Spring Cloud đặt logic hạ tầng **trong** app Java; Kubernetes đặt nó **ngoài** app. Trên Kubernetes thường bỏ Eureka, giữ Gateway và circuit breaker.

- Client-side: chọn instance, retry đúng, chỉ Java
- Server-side: mọi ngôn ngữ, gỡ pod khi readiness fail
- Đừng chạy hai hệ discovery song song

### Ghi nhớ
- Discovery luôn cần retry và timeout đi kèm.
- Thiếu `@LoadBalanced` thì tên service lỗi `UnknownHostException`.
- Ribbon, Hystrix, Zuul 1 đã ngừng; chỉ Eureka còn duy trì.
- Lệch train và Boot gây `ClassNotFoundException`.
### Điểm phỏng vấn
- Eureka có chuyển request không? → Không, chỉ là danh bạ, bên gọi tự chọn.
- Instance crash mà nửa request vẫn lỗi? → Self-preservation giữ instance chết; thêm retry.
- Gateway thỉnh thoảng treo vài giây? → Filter gọi code chặn trên event loop.
### Lỗi thường gặp
- Gọi JDBC hay `Thread.sleep` trong filter của gateway WebFlux.
- Retry ở gateway cho request không idempotent như POST.
- Tin rằng Eureka biết instance trả 500 là đã hỏng.
::::

## 1. Spring Cloud giải quyết gì

**Ý chính:** tách service làm phát sinh việc monolith không cần; mỗi việc là một dự án Spring Cloud.

| Bài toán | Dự án Spring Cloud | Trên Kubernetes thường dùng |
| --- | --- | --- |
| Cấu hình tập trung, theo môi trường | Config Server/Client | ConfigMap, Secret, External Secrets |
| Tìm instance đang sống | Eureka (hoặc Consul, Zookeeper) | Service + DNS nội bộ |
| Chia tải giữa instance | Spring Cloud LoadBalancer (phía client) | kube-proxy / Service (phía server) |
| Cửa vào, định tuyến, xác thực | Spring Cloud Gateway | Ingress, Gateway API, hoặc vẫn Spring Cloud Gateway |
| Chịu lỗi | Spring Cloud CircuitBreaker + Resilience4j | Như nhau, hoặc service mesh |

Spring Cloud ra theo **release train** (2025.0, 2025.1), mỗi train khớp một dòng Boot; lệch train là nguồn `ClassNotFoundException` phổ biến nhất.

::::deep[Gọi service, tracing và các dự án Netflix cũ]
| Bài toán | Dự án Spring Cloud | Trên Kubernetes thường dùng |
| --- | --- | --- |
| Gọi service khác | OpenFeign, HTTP interface client | Như nhau |
| Tracing | Micrometer Tracing (Sleuth đã ngừng ở Boot 3) | OpenTelemetry |

- Lab trong bài dùng `spring-cloud-dependencies` 2025.1.0 với Boot 4.0.5.
- Dự án Netflix cũ đã ngừng: Ribbon (thay bằng LoadBalancer), Hystrix (thay bằng Resilience4j), Zuul 1 (thay bằng Gateway). Chỉ Eureka còn được duy trì.
::::

## 2. Config Server: cấu hình tập trung và refresh

**Ý chính:** Config Server phục vụ cấu hình từ Git theo `{application}/{profile}`; service lấy **lúc khởi động**, đổi lúc chạy cần refresh có chủ đích.

```properties
# service order
spring.application.name=order-service
spring.config.import=optional:configserver:http://config:8888
spring.cloud.config.fail-fast=true        # không có optional: thì không lấy được cấu hình là không khởi động
spring.cloud.config.retry.max-attempts=6
```

| Việc | Cách |
| --- | --- |
| Nạp cấu hình | `spring.config.import` (từ Boot 2.4, thay `bootstrap.yml`) |
| Tổ chức repo | `application.yml`, `order-service.yml`, `order-service-prod.yml`; file cụ thể hơn thắng |
| Refresh | `@RefreshScope` / `@ConfigurationProperties` dựng lại khi `POST /actuator/refresh`; Spring Cloud Bus phát cho mọi instance |
| Secret | Không để rõ trong Git: `{cipher}...` hoặc tốt hơn Vault / secret manager |

:::pitfall[Config Server là điểm hỏng chung lúc khởi động]{level=senior}
Config Server (hoặc Git phía sau) sập đúng lúc deploy hay autoscale thì instance mới không lên được. Chạy nhiều bản, có retry và `fail-fast`, cache repo Git cục bộ (`spring.cloud.config.server.git.basedir`).
:::

::::deep[Refresh, bootstrap cũ và review cấu hình]
- Muốn giữ `bootstrap.yml` kiểu cũ thì thêm `spring-cloud-starter-bootstrap`.
- Config Server đọc được từ Git, Vault hoặc JDBC.
- Spring Cloud Bus phát lệnh refresh qua Kafka/RabbitMQ. Không phải mọi thứ refresh được: DataSource, port, pool thread thường cần restart.
- Khi Config Server sập, instance cũ vẫn chạy bình thường; cân nhắc `optional:` cho cấu hình không bắt buộc.
- Cấu hình đổi phải qua review như code: một commit sai lan ra mọi service trong một lần refresh.
::::

## 3. Eureka: đăng ký, heartbeat và dữ liệu cũ

**Ý chính:** service tự đăng ký và gửi heartbeat; bên gọi cache danh sách, nên mọi tầng đều trễ so với thực tế.

| Thông số mặc định | Ý nghĩa |
| --- | --- |
| Heartbeat 30 s | `eureka.instance.lease-renewal-interval-in-seconds` |
| Hết hạn lease 90 s | Không nhận heartbeat 90 s thì instance được coi là hết hạn |
| Eviction chạy 60 s/lần | Server mới xoá instance hết hạn ở lượt quét kế tiếp |
| Client tải registry 30 s | `eureka.client.registry-fetch-interval-seconds` |
| Cache của LoadBalancer 35 s | `spring.cloud.loadbalancer.cache.ttl` |

Lab: Eureka, hai `order-service` cổng 18091 và 18092, một gateway. `kill -9` instance 18092 rồi gọi gateway mỗi giây trong 200 giây:

```text
ok=96 fail=98 last_failure_at=199s
registry vẫn có: order-service:18091, order-service:18092
Eureka UI: EMERGENCY! EUREKA MAY BE INCORRECTLY CLAIMING INSTANCES ARE UP WHEN THEY'RE NOT.
RENEWALS ARE LESSER THAN THRESHOLD AND HENCE THE INSTANCES ARE NOT BEING EXPIRED JUST TO BE SAFE.
```

Một nửa request lỗi hơn ba phút; Eureka **không bao giờ** xoá instance chết.

:::til[Self-preservation: Eureka ngừng xoá instance khi số heartbeat tụt]{level=senior}
Heartbeat dưới ngưỡng (mặc định 85%) thì Eureka đoán **mạng** hỏng, ngừng xoá instance để không làm trống danh bạ (AP). Cụm hai instance mất một là còn 50%, nên bật ngay. Cách đúng là bên gọi có timeout + retry sang instance khác.
:::

::::deep[Lab khởi động, tắt êm và healthcheck]
Sau khi cả hai đã đăng ký, gateway còn mất khoảng **30 giây** mới định tuyến được request đầu tiên, rồi chia đều:

```text
order 1 from :18091
order 2 from :18092
order 3 from :18091
order 4 from :18092
```

- `kill -9` mô phỏng crash: instance không kịp huỷ đăng ký.
- Có thể chỉnh `eureka.server.enable-self-preservation` và `renewal-percent-threshold`, nhưng không thay được timeout + retry phía bên gọi.
- **Tắt êm** (`SIGTERM`): Eureka client huỷ đăng ký trước khi tắt, chỉ còn độ trễ cache phía bên gọi (vài chục giây).
- Eureka không kiểm sức khỏe thật mặc định: instance còn heartbeat nhưng trả 500 vẫn là `UP`. Bật `eureka.client.healthcheck.enabled=true` để gửi trạng thái từ Actuator.
::::

## 4. Client-side load balancing và gọi service

**Ý chính:** **bên gọi** tự chọn instance từ danh sách cache (mặc định round robin); client HTTP chỉ hiểu tên service khi có `@LoadBalanced`.

```java
@Bean
@LoadBalanced
RestClient.Builder lbRestClient() { return RestClient.builder(); }

String order = lbRestClient.build()
    .get().uri("http://order-service/orders/{id}", 42)   // tên service, không phải host
    .retrieve().body(String.class);
```

Thiếu `@LoadBalanced` thì `http://order-service` bị tra DNS như host thường và lỗi `UnknownHostException`. Trong gateway, `uri: lb://order-service` làm việc tương tự.

:::tradeoff[Client-side load balancing (Eureka + LoadBalancer) hay server-side (Kubernetes Service)]{level=senior}
| | Client-side | Server-side (Service/kube-proxy, mesh) |
| --- | --- | --- |
| Mạnh | Thấy từng instance, chọn theo zone/trọng số, retry đúng instance khác, không hop trung gian | Không phụ thuộc ngôn ngữ, readiness fail là gỡ pod ngay |
| Yếu | Client phải là Java/Spring; cache cũ như lab | Không biết instance nào lỗi; HTTP/2, gRPC chia tải kém nếu không có mesh |

Đã chạy Kubernetes thì thường bỏ Eureka, giữ Gateway và circuit breaker.
:::

::::deep[OpenFeign, HTTP interface và retry LoadBalancer]
- Lỗi `UnknownHostException` hay gặp khi copy code `RestTemplate` cũ.
- **OpenFeign** (interface có `@FeignClient`) đang ở chế độ bảo trì; Spring Framework 6+ có HTTP interface client (`@HttpExchange`), nên dùng cho code mới.
- Retry sang instance khác: `spring.cloud.loadbalancer.retry.enabled=true` (cần Spring Retry) hoặc retry ở gateway như mục 5.
- Server-side ít phải cấu hình hơn; chuyển lên Kubernetes thì dùng tên Service thay Eureka.
::::

## 5. Spring Cloud Gateway: route, predicate, filter

**Ý chính:** **predicate** chọn **route**, chuỗi **filter** xử lý request, rồi chuyển tới đích; có bản WebFlux và Server MVC (chạy được trên virtual thread).

```properties
spring.cloud.gateway.server.webflux.routes[0].id=orders
spring.cloud.gateway.server.webflux.routes[0].uri=lb://order-service
spring.cloud.gateway.server.webflux.routes[0].predicates[0]=Path=/api/orders/**
spring.cloud.gateway.server.webflux.routes[0].filters[0]=StripPrefix=1
spring.cloud.gateway.server.webflux.routes[0].filters[1]=Retry=2
```

Chạy lại lab với `Retry=2`, instance chết **vẫn** trong registry:

```text
with Retry=2: ok=40 fail=0
order 8 from :18091 0.0037s
```

Mỗi lần thử đi lại qua load balancer nên round robin chọn instance còn sống.

| Filter / tính năng | Dùng để |
| --- | --- |
| `StripPrefix`, `RewritePath`, `PrefixPath` | Đổi đường dẫn trước khi chuyển |
| `RequestRateLimiter` + Redis | Giới hạn theo user/IP ([rate limiting](/posts/rate-limiting-thuat-toan-va-redis)) |
| `Retry` | Thử lại lỗi tạm thời, chỉ request idempotent |

:::pitfall[Gọi code chặn trong gateway WebFlux]{level=senior}
Gateway WebFlux chạy trên vài thread event loop; filter gọi JDBC, `RestTemplate` hay `Thread.sleep` là vài request đủ làm đứng cả gateway. Dùng API reactive (`WebClient`, Redis reactive) hoặc chuyển sang Gateway Server MVC.
:::

:::pitfall[Retry ở gateway cho request không idempotent]{level=mid}
`POST /payments` có thể đã trừ tiền rồi mới mất kết nối; gửi lại là trừ hai lần. Chỉ retry GET hoặc endpoint có idempotency key ([idempotency](/posts/idempotency-trong-he-thong-phan-tan)), không retry ở nhiều tầng.
:::

::::deep[Prefix cấu hình, filter khác và Retry]
| Filter | Dùng để |
| --- | --- |
| `AddRequestHeader`, `RemoveRequestHeader` | Thêm request id, xoá header nội bộ |
| `TokenRelay` | Chuyển access token OAuth2 của người dùng xuống service |
| `CircuitBreaker` + fallback URI | Ngắt mạch khi service đích lỗi liên tục |

- Prefix đổi sang `spring.cloud.gateway.server.webflux.*` từ Spring Cloud 2025.0 (trước đó `spring.cloud.gateway.*`); bài viết cũ dùng prefix cũ.
- WebFlux là bản mặc định lâu nay (non-blocking); Server MVC là bản servlet.
- Filter `Retry` mặc định thử lại khi lỗi I/O (ví dụ connection refused) hoặc 5xx với method GET.
- Số thread event loop khoảng bằng số core; code chặn làm đứng cả route không liên quan.
- Đừng đặt nghiệp vụ hay gộp dữ liệu phức tạp vào gateway: nó là chỗ hỏng chung của mọi request.
::::

## 6. Circuit breaker trong Spring Cloud

**Ý chính:** `CircuitBreakerFactory` là lớp trừu tượng, thường cài bằng Resilience4j; mạch mở thì trả fallback ngay, không chờ timeout.

```java
String order = cbFactory.create("order-service").run(
    () -> client.get().uri("http://order-service/orders/{id}", id).retrieve().body(String.class),
    ex -> "order temporarily unavailable");
```

Trong gateway: filter `CircuitBreaker=name=orders,fallbackUri=forward:/fallback/orders`.

::::deep[Annotation Resilience4j và cấu hình ngưỡng]
- Annotation `@CircuitBreaker(name = ..., fallbackMethod = ...)` là của Resilience4j trực tiếp, dựa trên proxy nên dính bẫy self-invocation ([Spring AOP](/posts/spring-aop-proxy-advice-va-bean-post-processor)).
- Thứ tự lớp bọc, ngưỡng, bulkhead và fallback: [timeout, retry và circuit breaker](/posts/timeout-retry-va-circuit-breaker).
::::

## 7. Khi nào dùng Spring Cloud, khi nào để Kubernetes lo

**Ý chính:** Spring Cloud đặt logic hạ tầng **trong** app Java, Kubernetes đặt **ngoài**; đừng chạy hai hệ discovery song song.

| Tình huống | Gợi ý |
| --- | --- |
| Chạy VM/bare metal, toàn Java | Eureka + Config Server + Gateway hợp lý |
| Chạy Kubernetes | Bỏ Eureka (dùng Service DNS), cấu hình bằng ConfigMap/Secret; giữ Gateway nếu cần route theo logic Java, giữ Resilience4j |
| Nhiều ngôn ngữ | Ưu tiên giải pháp ngoài app (Ingress, mesh, OpenTelemetry) |
| Team nhỏ, ít service | Modular monolith trước; Spring Cloud là chi phí vận hành thêm |

::::deep[Spring Cloud Kubernetes]
Spring Cloud Kubernetes đọc ConfigMap như Config Server và dùng API Kubernetes làm discovery, nếu muốn giữ code Spring Cloud khi chuyển lên cluster.
::::

## Bài tập

### Bài 1: Instance chết vẫn nhận request

Dựng lab: Eureka, hai instance `order-service`, một gateway route `lb://order-service`. `kill -9` một instance, gọi gateway liên tục. Giải thích vì sao lỗi kéo dài, và sửa để người dùng không thấy lỗi mà không cần chờ Eureka.

::::deep[Lời giải Bài 1]
Ba ứng dụng Boot 4.0.5 + Spring Cloud 2025.1.0:

```java
@SpringBootApplication @EnableEurekaServer
public class EurekaApp { public static void main(String[] a) { SpringApplication.run(EurekaApp.class, a); } }

@SpringBootApplication @RestController
public class OrderApp {
  @Value("${server.port}") int port;
  public static void main(String[] a) { SpringApplication.run(OrderApp.class, a); }
  @GetMapping("/orders/{id}") String order(@PathVariable long id) { return "order " + id + " from :" + port; }
}

@SpringBootApplication
public class GatewayApp { public static void main(String[] a) { SpringApplication.run(GatewayApp.class, a); } }
```

```properties
# eureka: server.port=18761, register-with-eureka=false, fetch-registry=false
# order:  spring.application.name=order-service
#         eureka.client.service-url.defaultZone=http://localhost:18761/eureka
# gateway:
spring.cloud.gateway.server.webflux.routes[0].id=orders
spring.cloud.gateway.server.webflux.routes[0].uri=lb://order-service
spring.cloud.gateway.server.webflux.routes[0].predicates[0]=Path=/api/orders/**
spring.cloud.gateway.server.webflux.routes[0].filters[0]=StripPrefix=1
```

Kết quả sau `kill -9` (một request mỗi giây, 200 giây): `ok=96 fail=98`, registry vẫn còn cả hai instance, giao diện Eureka báo EMERGENCY.

Vì sao:
1. Crash không kịp huỷ đăng ký; Eureka chỉ biết qua việc thiếu heartbeat (lease 90 s, quét 60 s).
2. Mất một trong hai instance làm heartbeat còn 50%, dưới ngưỡng 85%, nên self-preservation bật và Eureka ngừng xoá instance.
3. Cache registry của gateway (30 s) và cache LoadBalancer (35 s) cộng thêm độ trễ, kể cả khi Eureka đã xoá.

Sửa phía bên gọi (không chờ registry):

```properties
spring.cloud.gateway.server.webflux.routes[0].filters[1]=Retry=2
```

Chạy lại: `with Retry=2: ok=40 fail=0` dù instance chết vẫn trong registry. Thêm cho production:
- Timeout kết nối và phản hồi ngắn cho gateway (`spring.cloud.gateway.server.webflux.httpclient.connect-timeout`, `response-timeout`), để lần thử đầu thất bại nhanh.
- Retry chỉ cho request idempotent.
- `eureka.client.healthcheck.enabled=true` và graceful shutdown để trường hợp tắt bình thường được huỷ đăng ký ngay.
- Cụm lớn hơn làm self-preservation ít bị kích hoạt sai; trên Kubernetes, readiness gỡ pod khỏi Service gần như tức thì.
::::

### Bài 2: Thiết kế cấu hình cho 12 service, 3 môi trường

Hệ thống có 12 service, môi trường dev/staging/prod, chạy trên VM. Yêu cầu: không để secret trong Git, đổi feature flag không cần restart, một commit cấu hình sai không được làm sập cả prod cùng lúc. Đề xuất cách tổ chức với Spring Cloud Config.

::::deep[Lời giải Bài 2]
- **Repo**: một repo cấu hình riêng (không chung repo code), cấu trúc `application.yml` (chung mọi service), `{service}.yml`, `{service}-{profile}.yml`. Nhánh hoặc label theo môi trường (`spring.cloud.config.label=prod`), merge vào nhánh prod phải qua review.
- **Secret**: không nằm trong Git. Dùng Vault backend của Config Server (composite: Git cho cấu hình thường, Vault cho secret), hoặc secret manager của cloud. Nếu buộc dùng `{cipher}`, khoá giải mã chỉ nằm ở Config Server.
- **Feature flag**: đặt trong `@ConfigurationProperties` + refresh. Webhook của Git gọi `/monitor` của Config Server, Spring Cloud Bus phát sự kiện refresh. Feature flag thay đổi nhiều thì nên dùng hệ chuyên (Unleash, LaunchDarkly) thay vì Config Server.
- **Không sập cùng lúc**: refresh theo đợt (bus cho phép chỉ định `destination` theo service/instance), canary trên một instance trước; có validate cấu hình (`@Validated` trên properties) để giá trị sai làm refresh thất bại thay vì chạy với giá trị hỏng.
- **Sẵn sàng**: Config Server chạy ít nhất 2 bản sau load balancer, client có `fail-fast` + retry, Config Server giữ bản clone Git cục bộ để Git sập vẫn phục vụ được.
::::

## Ghi nhớ

- [ ] Mỗi dự án Spring Cloud giải bài toán gì, và thứ tương đương trên Kubernetes.
- [ ] Instance chết vẫn nhận request: heartbeat, lease, self-preservation, các tầng cache.
- [ ] Discovery luôn đi kèm timeout + retry phía bên gọi.
- [ ] Thiếu `@LoadBalanced` là `UnknownHostException`.
- [ ] Gateway: route, predicate, filter; WebFlux không gọi code chặn.
- [ ] Retry ở gateway chỉ an toàn với request idempotent.

## Từ vựng tiếng Anh

| Term | Phát âm | Nghĩa | Ví dụ câu tiếng Anh dùng trong phỏng vấn |
| --- | --- | --- | --- |
| service registry | /ˈsɝː.vɪs ˈredʒ.ɪ.stri/ | danh bạ service | "Eureka is just a registry; it never forwards requests." |
| heartbeat | /ˈhɑːrt.biːt/ | tín hiệu còn sống định kỳ | "Each instance sends a heartbeat every thirty seconds." |
| lease | /liːs/ | hợp đồng thuê, thời hạn đăng ký | "The lease expires after ninety seconds without a heartbeat." |
| self-preservation | /ˌself prez.ɚˈveɪ.ʃən/ | chế độ tự bảo vệ | "Self-preservation kept the dead instance in the registry." |
| stale | /steɪl/ | cũ, lỗi thời | "The gateway was routing to a stale instance from its cache." |
| client-side load balancing | /ˈklaɪ.ənt saɪd loʊd ˈbæl.ən.sɪŋ/ | chia tải phía client | "With client-side load balancing the caller picks the instance." |
| predicate | /ˈpred.ɪ.kət/ | điều kiện khớp | "The route's path predicate matches /api/orders/**." |
| release train | /rɪˈliːs treɪn/ | bộ phiên bản phát hành cùng nhau | "Our release train has to match the Spring Boot line." |
| fail fast | /feɪl fæst/ | lỗi sớm | "The client fails fast if it can't reach the config server." |
| event loop | /ɪˈvent luːp/ | vòng lặp sự kiện | "Blocking calls on the event loop froze every route." |

---

Ghi chép tự tổng hợp từ tài liệu chính thức và kinh nghiệm thực tế.
