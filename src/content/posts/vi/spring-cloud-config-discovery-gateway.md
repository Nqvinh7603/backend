---
title: "Service discovery, cấu hình tập trung và gateway: nền tảng lo hay thư viện lo (Spring Cloud)"
description: "Vì sao không viết cứng host:port và cấu hình cho từng instance; bốn việc mọi hệ nhiều service phải giải (discovery, cấu hình chung, cửa vào, chịu lỗi) và chọn để Kubernetes/mesh lo hay để thư viện trong app lo. Spring Cloud (Config, Eureka, LoadBalancer, Gateway, CircuitBreaker) với lab chạy thật; cách duyệt cấu hình AI viết."
date: 2026-11-19
area: spring
level: senior
kind: concept
series: backend-advanced
tags: [spring-cloud, eureka, api-gateway, config-server, service-discovery]
---

:::summary
```mermaid
flowchart LR
  A["Gọi service theo tên"] --> P["Nền tảng lo: K8s DNS, ConfigMap, mesh"]
  A --> L["Thư viện lo: Eureka, Config Server, Resilience4j"]
  P --> R["Bên gọi vẫn cần timeout + retry"]
  L --> R
```

- Hệ nhiều service luôn phải giải bốn việc: tìm instance sống, cấu hình chung, một cửa vào, chịu lỗi khi service khác chết.
- Mỗi việc có hai chỗ đặt: **nền tảng** (Kubernetes, Consul, Envoy) hoặc **thư viện** trong app (Spring Cloud).
- Danh bạ service luôn trễ so với thực tế: lab `kill -9` một instance, **98/194** request lỗi trong 200 giây.
- Vì vậy bên gọi luôn cần timeout và retry; `Retry=2` ở gateway đưa lab về **40/40** thành công.
- Đã chạy Kubernetes thì thường bỏ Eureka và Config Server, vẫn giữ gateway và circuit breaker.

**Đọc tiếp nếu:** bạn đang chọn giữa Eureka và Kubernetes Service, hoặc sắp duyệt cấu hình gateway, retry do AI viết.
:::

::::sheet
### Spring Cloud là gì
Tách thành nhiều service làm phát sinh việc monolith không cần. Mỗi việc là một dự án Spring Cloud, đi theo **release train** (2025.1 với Boot 4.0/4.1, 2026.0 với Boot 4.2).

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

## 1. Vấn đề thật

`payment-service` gọi 6 instance `order-service` qua danh sách `host:port` viết cứng. Autoscale thêm 2 instance thì chúng không nhận request nào; một instance chết vẫn nhận 1/6 lượt gọi. Đổi timeout phải sửa 6 file, sót một file là một instance chạy cấu hình khác.

## 2. Vì sao địa chỉ và cấu hình không viết cứng được

**Ý chính:** trong hệ nhiều service, địa chỉ và cấu hình đổi liên tục; phải có một nguồn sự thật chung và bên gọi phải chịu được việc nguồn đó trễ.

```mermaid
flowchart LR
  P["payment-service"] -->|"hỏi tên order-service"| D["Discovery: tên → instance sống"]
  P --> O1["order #1"]
  P -.->|"đã chết, danh bạ chưa biết"| O2["order #2"]
  C["Nguồn cấu hình chung"] -.-> P
  C -.-> O1
```

Bốn việc này có ở mọi stack, không riêng Java:

| Việc | Vì sao cần | Nền tảng làm | Thư viện làm |
| --- | --- | --- | --- |
| **Service discovery** (tìm instance) | IP đổi khi scale, restart | Kubernetes Service + DNS, Consul DNS | Eureka, client Consul |
| **Cấu hình tập trung** | 6 instance phải cùng một giá trị | ConfigMap, Secret, Consul KV | Config Server |
| **Gateway** (cửa vào chung) | xác thực, rate limit, route ở một chỗ | Ingress, Gateway API, Envoy | Spring Cloud Gateway |
| **Chịu lỗi** | service chết không kéo cả hệ | service mesh (Envoy, Istio, Linkerd) | Resilience4j |

Điểm chung: danh bạ nào cũng cũ đi vài giây tới vài chục giây. Instance crash không kịp báo; nó chỉ biến mất khỏi danh sách sau một chu kỳ kiểm tra.

## 3. Mô hình tư duy

**Ý chính:** đặt logic hạ tầng ở một chỗ duy nhất; ưu tiên nền tảng khi có, dùng thư viện khi cần biết từng instance hoặc khi không có nền tảng.

| Chọn | Dùng khi | Không dùng khi |
| --- | --- | --- |
| Nền tảng (K8s Service, ConfigMap, mesh) | đã chạy Kubernetes, nhiều ngôn ngữ | chạy VM, không ai vận hành mesh |
| Thư viện (Eureka, Config Server) | VM hoặc bare metal, toàn Java | đã có Kubernetes: thành hai hệ discovery |
| Gateway trong app (Spring Cloud Gateway) | route, filter theo logic Java | chỉ cần TLS và route theo path: Ingress đủ |
| Circuit breaker trong app | cần fallback theo nghiệp vụ | mesh đã ngắt mạch, không cần fallback riêng |

Ba quy tắc:

- Một việc, một hệ. Đừng chạy Eureka song song với Kubernetes Service.
- Discovery không thay timeout và retry: danh bạ luôn trễ.
- Cấu hình đổi lúc chạy là thay đổi production: phải review, có canary.

## 4. Trong Java

**Ý chính:** Spring Cloud là bộ thư viện trên Boot cho đủ bốn việc; vài dòng cấu hình là service gọi nhau theo tên.

```properties
# order-service: lấy cấu hình lúc khởi động, đăng ký vào Eureka
spring.application.name=order-service
spring.config.import=optional:configserver:http://config:8888
eureka.client.service-url.defaultZone=http://localhost:18761/eureka

# gateway: route theo tên service, retry khi instance chết
spring.cloud.gateway.server.webflux.routes[0].id=orders
spring.cloud.gateway.server.webflux.routes[0].uri=lb://order-service
spring.cloud.gateway.server.webflux.routes[0].predicates[0]=Path=/api/orders/**
spring.cloud.gateway.server.webflux.routes[0].filters[0]=StripPrefix=1
spring.cloud.gateway.server.webflux.routes[0].filters[1]=Retry=2
```

Ngôn ngữ khác: Go và Node.js thường dựa vào DNS của Kubernetes hoặc client Consul; .NET có Steeltoe (client Eureka, Config Server) và YARP làm gateway.

::::deep[Bản đồ dự án Spring Cloud và các dự án Netflix cũ]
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

**Hình dung:** Eureka là danh bạ in lại mỗi 30 giây; LoadBalancer chọn số trong danh bạ; Gateway là lễ tân. Danh bạ có thể còn số người đã nghỉ việc, nên người gọi phải biết gọi số khác khi không ai nhấc máy.

| Bài toán | Dự án Spring Cloud | Trên Kubernetes thường dùng |
| --- | --- | --- |
| Cấu hình tập trung, theo môi trường | Config Server/Client | ConfigMap, Secret, External Secrets |
| Tìm instance đang sống | Eureka (hoặc Consul, Zookeeper) | Service + DNS nội bộ |
| Chia tải giữa instance | Spring Cloud LoadBalancer (phía client) | kube-proxy / Service (phía server) |
| Cửa vào, định tuyến, xác thực | Spring Cloud Gateway | Ingress, Gateway API, hoặc vẫn Spring Cloud Gateway |
| Chịu lỗi | Spring Cloud CircuitBreaker + Resilience4j | Như nhau, hoặc service mesh |
| Gọi service khác | OpenFeign, HTTP interface client | Như nhau |
| Tracing | Micrometer Tracing (Sleuth đã ngừng ở Boot 3) | OpenTelemetry |

- Spring Cloud ra theo **release train**, mỗi train khớp một dòng Boot: 2025.0 (Boot 3.5), 2025.1 "Oakwood" (Boot 4.0/4.1), 2026.0 "Paddington" (Boot 4.2, GA 11/2026). Lệch train là nguồn `ClassNotFoundException` phổ biến nhất.
- Lab trong bài dùng `spring-cloud-dependencies` 2025.1.0 với Boot 4.0.5.
- Dự án Netflix cũ đã ngừng: Ribbon (thay bằng LoadBalancer), Hystrix (thay bằng Resilience4j), Zuul 1 (thay bằng Gateway). Chỉ Eureka còn được duy trì (Spring Cloud Netflix vẫn có trong train 2026.0).
::::

::::deep[Config Server: cấu hình tập trung và refresh]
Config Server phục vụ cấu hình từ Git theo `{application}/{profile}`; service lấy **lúc khởi động**, đổi lúc chạy cần refresh có chủ đích.

```properties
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

- Muốn giữ `bootstrap.yml` kiểu cũ thì thêm `spring-cloud-starter-bootstrap`.
- Config Server đọc được từ Git, Vault hoặc JDBC.
- Spring Cloud Bus phát lệnh refresh qua Kafka/RabbitMQ. Không phải mọi thứ refresh được: DataSource, port, pool thread thường cần restart.
- Khi Config Server sập, instance cũ vẫn chạy bình thường; cân nhắc `optional:` cho cấu hình không bắt buộc.
- Cấu hình đổi phải qua review như code: một commit sai lan ra mọi service trong một lần refresh.
- Phía nền tảng: ConfigMap gắn dạng volume được kubelet cập nhật sau một khoảng trễ; gắn dạng biến môi trường thì phải restart pod mới thấy giá trị mới.
::::

::::deep[Eureka: đăng ký, heartbeat, self-preservation và lab]
Service tự đăng ký và gửi heartbeat; bên gọi cache danh sách, nên mọi tầng đều trễ so với thực tế.

| Thông số mặc định | Ý nghĩa |
| --- | --- |
| Heartbeat 30 s | `eureka.instance.lease-renewal-interval-in-seconds` |
| Hết hạn lease 90 s | Không nhận heartbeat 90 s thì instance được coi là hết hạn |
| Eviction chạy 60 s/lần | Server mới xoá instance hết hạn ở lượt quét kế tiếp |
| Client tải registry 30 s | `eureka.client.registry-fetch-interval-seconds` |
| Cache của LoadBalancer 35 s | `spring.cloud.loadbalancer.cache.ttl` |

Lab: Eureka, hai `order-service` cổng 18091 và 18092, một gateway. Sau khi cả hai đã đăng ký, gateway còn mất khoảng **30 giây** mới định tuyến được request đầu tiên, rồi chia đều:

```text
order 1 from :18091
order 2 from :18092
order 3 from :18091
order 4 from :18092
```

`kill -9` instance 18092 rồi gọi gateway mỗi giây trong 200 giây:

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

- `kill -9` mô phỏng crash: instance không kịp huỷ đăng ký.
- Có thể chỉnh `eureka.server.enable-self-preservation` và `renewal-percent-threshold`, nhưng không thay được timeout + retry phía bên gọi.
- **Tắt êm** (`SIGTERM`): Eureka client huỷ đăng ký trước khi tắt, chỉ còn độ trễ cache phía bên gọi (vài chục giây).
- Eureka không kiểm sức khỏe thật mặc định: instance còn heartbeat nhưng trả 500 vẫn là `UP`. Bật `eureka.client.healthcheck.enabled=true` để gửi trạng thái từ Actuator.
::::

::::deep[Client-side load balancing và gọi service]
**Bên gọi** tự chọn instance từ danh sách cache (mặc định round robin); client HTTP chỉ hiểu tên service khi có `@LoadBalanced`.

```java
@Bean
@LoadBalanced
RestClient.Builder lbRestClient() { return RestClient.builder(); }

String order = lbRestClient.build()
    .get().uri("http://order-service/orders/{id}", 42)   // tên service, không phải host
    .retrieve().body(String.class);
```

Thiếu `@LoadBalanced` thì `http://order-service` bị tra DNS như host thường và lỗi `UnknownHostException` (hay gặp khi copy code `RestTemplate` cũ). Trong gateway, `uri: lb://order-service` làm việc tương tự.

:::tradeoff[Client-side load balancing (Eureka + LoadBalancer) hay server-side (Kubernetes Service)]{level=senior}
| | Client-side | Server-side (Service/kube-proxy, mesh) |
| --- | --- | --- |
| Mạnh | Thấy từng instance, chọn theo zone/trọng số, retry đúng instance khác, không hop trung gian | Không phụ thuộc ngôn ngữ, readiness fail là gỡ pod ngay |
| Yếu | Client phải là Java/Spring; cache cũ như lab | Không biết instance nào lỗi; HTTP/2, gRPC chia tải kém nếu không có mesh |

Đã chạy Kubernetes thì thường bỏ Eureka, giữ Gateway và circuit breaker.
:::

- **OpenFeign** (interface có `@FeignClient`) được coi là feature-complete, chỉ nhận sửa lỗi; Spring Framework 6+ có HTTP interface client (`@HttpExchange`), nên dùng cho code mới.
- Retry sang instance khác: `spring.cloud.loadbalancer.retry.enabled=true` (cần Spring Retry) hoặc retry ở gateway.
- Server-side ít phải cấu hình hơn; chuyển lên Kubernetes thì dùng tên Service thay Eureka.
::::

::::deep[Spring Cloud Gateway: route, predicate, filter]
**Predicate** chọn **route**, chuỗi **filter** xử lý request, rồi chuyển tới đích; có bản WebFlux và Server MVC (chạy được trên virtual thread).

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
| `AddRequestHeader`, `RemoveRequestHeader` | Thêm request id, xoá header nội bộ |
| `TokenRelay` | Chuyển access token OAuth2 của người dùng xuống service |
| `CircuitBreaker` + fallback URI | Ngắt mạch khi service đích lỗi liên tục |

:::pitfall[Gọi code chặn trong gateway WebFlux]{level=senior}
Gateway WebFlux chạy trên vài thread event loop; filter gọi JDBC, `RestTemplate` hay `Thread.sleep` là vài request đủ làm đứng cả gateway. Dùng API reactive (`WebClient`, Redis reactive) hoặc chuyển sang Gateway Server MVC.
:::

:::pitfall[Retry ở gateway cho request không idempotent]{level=mid}
`POST /payments` có thể đã trừ tiền rồi mới mất kết nối; gửi lại là trừ hai lần. Chỉ retry GET hoặc endpoint có idempotency key ([idempotency](/posts/idempotency-trong-he-thong-phan-tan)), không retry ở nhiều tầng.
:::

- Prefix đổi sang `spring.cloud.gateway.server.webflux.*` (bản Server MVC: `spring.cloud.gateway.server.webmvc.*`) từ Spring Cloud 2025.0 (trước đó `spring.cloud.gateway.*`); bài viết cũ dùng prefix cũ.
- Starter cũng đổi tên: `spring-cloud-starter-gateway-server-webflux` và `spring-cloud-starter-gateway-server-webmvc`; train 2025.1 đã gỡ các artifact cũ bị deprecate.
- WebFlux là bản mặc định lâu nay (non-blocking); Server MVC là bản servlet.
- Filter `Retry` mặc định thử lại khi lỗi I/O (ví dụ connection refused) hoặc 5xx với method GET.
- Số thread event loop khoảng bằng số core; code chặn làm đứng cả route không liên quan.
- Đừng đặt nghiệp vụ hay gộp dữ liệu phức tạp vào gateway: nó là chỗ hỏng chung của mọi request.
::::

::::deep[Circuit breaker trong Spring Cloud]
`CircuitBreakerFactory` là lớp trừu tượng, thường cài bằng Resilience4j; mạch mở thì trả fallback ngay, không chờ timeout.

```java
String order = cbFactory.create("order-service").run(
    () -> client.get().uri("http://order-service/orders/{id}", id).retrieve().body(String.class),
    ex -> "order temporarily unavailable");
```

- Trong gateway: filter `CircuitBreaker=name=orders,fallbackUri=forward:/fallback/orders`.
- Annotation `@CircuitBreaker(name = ..., fallbackMethod = ...)` là của Resilience4j trực tiếp, dựa trên proxy nên dính bẫy self-invocation ([Spring AOP](/posts/spring-aop-proxy-advice-va-bean-post-processor)).
- Thứ tự lớp bọc, ngưỡng, bulkhead và fallback: [timeout, retry và circuit breaker](/posts/timeout-retry-va-circuit-breaker).
::::

::::deep[Khi nào dùng Spring Cloud, khi nào để Kubernetes lo]
| Tình huống | Gợi ý |
| --- | --- |
| Chạy VM/bare metal, toàn Java | Eureka + Config Server + Gateway hợp lý |
| Chạy Kubernetes | Bỏ Eureka (dùng Service DNS), cấu hình bằng ConfigMap/Secret; giữ Gateway nếu cần route theo logic Java, giữ Resilience4j |
| Nhiều ngôn ngữ | Ưu tiên giải pháp ngoài app (Ingress, mesh, OpenTelemetry) |
| Team nhỏ, ít service | Modular monolith trước ([ranh giới service](/posts/microservices-ranh-gioi-service)); Spring Cloud là chi phí vận hành thêm |

Spring Cloud Kubernetes đọc ConfigMap như Config Server và dùng API Kubernetes làm discovery, nếu muốn giữ code Spring Cloud khi chuyển lên cluster.
::::

## 5. Làm việc với AI

**Ý chính:** AI viết cấu hình Spring Cloud rất nhanh nhưng hay chép prefix cũ và bật retry cho mọi thứ; phần bạn phải kiểm là phiên bản, retry và chỗ đặt logic.

**Giao cho AI:** sinh khung route gateway, chuyển cấu hình từ prefix cũ sang mới, viết script gọi liên tục để đo lỗi khi `kill -9` một instance, tóm tắt log Eureka.

**Tự kiểm trong code AI viết:**

- [ ] Phiên bản train khớp dòng Boot (2025.1 cho Boot 4.0/4.1, 2026.0 cho Boot 4.2).
- [ ] Prefix là `spring.cloud.gateway.server.webflux.*` hoặc `.webmvc.*`, không phải `spring.cloud.gateway.routes`.
- [ ] `Retry` chỉ cho GET hoặc endpoint có idempotency key, và chỉ ở một tầng.
- [ ] Gateway có timeout kết nối và phản hồi, để lần thử đầu thất bại nhanh.
- [ ] Filter trong gateway WebFlux không gọi JDBC, `RestTemplate`, `block()`.
- [ ] Không chạy Eureka khi đã có Kubernetes Service, trừ khi có lý do ghi rõ.
- [ ] Không có secret dạng rõ trong repo cấu hình.

**Prompt mẫu:**

```text
Hệ thống: 8 service Spring Boot 4.2 trên Kubernetes, gateway là Spring Cloud Gateway.
1. Liệt kê phần nào nên để Kubernetes lo (discovery, cấu hình) và phần nào giữ trong app.
2. Viết route cho order-service với prefix spring.cloud.gateway.server.webflux.
3. Retry chỉ cho GET, có connect-timeout và response-timeout; giải thích từng con số.
4. Nêu cách kiểm: kill một pod, gọi liên tục 200 giây, đếm lỗi.
Ghi rõ phiên bản Spring Cloud bạn giả định.
```

## 6. Bài tập thời AI

**Ý chính:** luyện phán đoán: duyệt cấu hình AI viết, chọn thiết kế, đọc sự cố.

### Bài 1: Duyệt cấu hình gateway AI viết

AI sinh cấu hình dưới đây, kèm mô tả "chịu lỗi tốt: retry mọi request 3 lần, kiểm quota trong filter". Tìm hai lỗi và sửa.

```properties
spring.cloud.gateway.routes[0].id=payments
spring.cloud.gateway.routes[0].uri=lb://payment-service
spring.cloud.gateway.routes[0].predicates[0]=Path=/api/payments/**
spring.cloud.gateway.routes[0].filters[0].name=Retry
spring.cloud.gateway.routes[0].filters[0].args.retries=3
spring.cloud.gateway.routes[0].filters[0].args.methods=GET,POST
# QuotaFilter (WebFlux): quotaRepository.findByUser(user) gọi JDBC
```

::::deep[Lời giải Bài 1]
- Retry `POST /api/payments`: request có thể đã trừ tiền rồi mới mất kết nối; gửi lại là trừ hai lần. Chỉ retry GET, hoặc buộc client gửi idempotency key và service kiểm key.
- `QuotaFilter` gọi JDBC trên event loop: vài request chậm là chiếm hết thread `reactor-http-nio-*`, mọi route đứng. Dùng Redis reactive (`RequestRateLimiter`) hoặc chuyển sang Gateway Server MVC.
- Lỗi phụ: prefix `spring.cloud.gateway.routes` là prefix cũ; từ 2025.0 dùng `spring.cloud.gateway.server.webflux.routes`.
- Test chứng minh: gọi `POST` với service đích cố tình đóng kết nối sau khi ghi DB, đếm số bản ghi; thread dump gateway khi bắn tải vào route có `QuotaFilter`.
::::

### Bài 2: Chọn cách quản lý cấu hình cho 12 service, 3 môi trường

Hệ thống có 12 service, môi trường dev/staging/prod, chạy trên VM. Yêu cầu: không để secret trong Git, đổi feature flag không cần restart, một commit cấu hình sai không được làm sập cả prod cùng lúc. AI đưa hai phương án: **Spring Cloud Config + Git + Vault** và **file `.env` trên từng VM do Ansible đẩy**. Chọn và nêu điều gì làm lựa chọn đổi khi chuyển lên Kubernetes.

::::deep[Lời giải Bài 2]
Trên VM chọn Config Server: một nguồn có review, refresh không restart, canary được. File `.env` đẩy bằng Ansible không refresh được lúc chạy và dễ lệch giữa các VM. Lên Kubernetes thì chuyển sang ConfigMap/Secret (kèm External Secrets), hoặc Spring Cloud Kubernetes nếu muốn giữ code.

- **Repo**: một repo cấu hình riêng (không chung repo code), cấu trúc `application.yml` (chung mọi service), `{service}.yml`, `{service}-{profile}.yml`. Nhánh hoặc label theo môi trường (`spring.cloud.config.label=prod`), merge vào nhánh prod phải qua review.
- **Secret**: không nằm trong Git. Dùng Vault backend của Config Server (composite: Git cho cấu hình thường, Vault cho secret), hoặc secret manager của cloud. Nếu buộc dùng `{cipher}`, khoá giải mã chỉ nằm ở Config Server.
- **Feature flag**: đặt trong `@ConfigurationProperties` + refresh. Webhook của Git gọi `/monitor` của Config Server, Spring Cloud Bus phát sự kiện refresh. Feature flag thay đổi nhiều thì nên dùng hệ chuyên (Unleash, LaunchDarkly) thay vì Config Server.
- **Không sập cùng lúc**: refresh theo đợt (bus cho phép chỉ định `destination` theo service/instance), canary trên một instance trước; có validate cấu hình (`@Validated` trên properties) để giá trị sai làm refresh thất bại thay vì chạy với giá trị hỏng.
- **Sẵn sàng**: Config Server chạy ít nhất 2 bản sau load balancer, client có `fail-fast` + retry, Config Server giữ bản clone Git cục bộ để Git sập vẫn phục vụ được.
::::

### Bài 3: Đọc sự cố instance chết vẫn nhận request

Eureka, hai instance `order-service`, một gateway route `lb://order-service`. Một instance bị `kill -9`. Gọi gateway mỗi giây trong 200 giây: `ok=96 fail=98`, registry vẫn có cả hai instance, giao diện Eureka báo EMERGENCY. Chẩn đoán, việc làm ngay, và sửa để người dùng không thấy lỗi mà không cần chờ Eureka.

::::deep[Lời giải Bài 3: lab đầy đủ]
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
# gateway: route như mục 4, chưa có Retry
```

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

## Ghi nhớ

- [ ] Kể được bốn việc của hệ nhiều service và thứ tương đương ở nền tảng lẫn thư viện.
- [ ] Giải thích được vì sao instance chết vẫn nhận request: heartbeat, lease, self-preservation, các tầng cache.
- [ ] Discovery luôn đi kèm timeout + retry phía bên gọi; retry chỉ cho request idempotent.
- [ ] Thiếu `@LoadBalanced` là `UnknownHostException`.
- [ ] Gateway: route, predicate, filter; WebFlux không gọi code chặn.
- [ ] Chọn được Kubernetes hay Spring Cloud cho từng việc, không chạy hai hệ discovery.
- [ ] Duyệt cấu hình Spring Cloud AI viết theo checklist ở mục 5: train, prefix, retry, timeout.

Đọc thêm: [ranh giới service](/posts/microservices-ranh-gioi-service), [timeout, retry và circuit breaker](/posts/timeout-retry-va-circuit-breaker), [Duyệt code AI viết](/posts/duyet-code-ai-viet).

::::deep[Tham khảo]
- [Spring Cloud Release: các dự án trong train 2026.0.0](https://docs.spring.io/spring-cloud-release/reference/spring-projects.html)
- [Spring Cloud 2025.1.0 (Oakwood)](https://spring.io/blog/2025/11/25/spring-cloud-2025-1-0-aka-oakwood-has-been-released/): Boot 4, gỡ artifact Gateway cũ.
- [Spring Cloud Gateway: cấu hình route](https://docs.spring.io/spring-cloud-gateway/reference/spring-cloud-gateway-server-webflux/configuring-route-predicate-factories-and-filter-factories.html) và [starter Server MVC](https://docs.spring.io/spring-cloud-gateway/reference/spring-cloud-gateway-server-webmvc/starter.html)
- [Spring Cloud OpenFeign](https://docs.spring.io/spring-cloud-openfeign/reference/): feature-complete, khuyên chuyển sang HTTP Service Clients.
::::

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
| config drift | /ˈkɒn.fɪɡ drɪft/ | cấu hình lệch giữa các instance | "Hard-coded settings on six hosts caused config drift." |

---

Ghi chép tự tổng hợp từ tài liệu chính thức và kinh nghiệm thực tế.
