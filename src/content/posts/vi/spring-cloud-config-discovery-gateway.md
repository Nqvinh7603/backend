---
title: "Service discovery, cấu hình tập trung và gateway: nền tảng lo hay thư viện lo (Spring Cloud)"
description: "Vì sao không viết cứng host:port và cấu hình cho từng instance; bốn việc mọi hệ nhiều service phải giải (discovery, cấu hình chung, cửa vào, chịu lỗi) và chọn để Kubernetes/mesh lo hay để thư viện trong app lo. Spring Cloud (Config, Eureka, LoadBalancer, Gateway, CircuitBreaker) với lab chạy thật; cách duyệt cấu hình AI viết."
date: 2026-11-19
area: spring
level: senior
access: pro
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

- Hệ nhiều service luôn phải giải bốn việc: **tìm instance sống**, **cấu hình chung**, **một cửa vào**, **chịu lỗi**.
- Mỗi việc có hai chỗ đặt: **nền tảng** (Kubernetes, Consul, Envoy) hoặc **thư viện** trong app (Spring Cloud).
- Danh bạ service luôn trễ: lab `kill -9` một instance, **98/194** request lỗi trong 200 giây.
- Vì vậy bên gọi luôn cần timeout và retry; `Retry=2` ở gateway đưa lab về **40/40** thành công.
- Đã chạy Kubernetes thì thường bỏ Eureka và Config Server, giữ gateway và circuit breaker.

**Đọc tiếp nếu:** bạn đang chọn giữa Eureka và Kubernetes Service, hoặc sắp duyệt cấu hình gateway AI viết.
:::

::::sheet
### Spring Cloud là gì
Tách thành nhiều service làm phát sinh việc monolith không cần. Mỗi việc là một dự án Spring Cloud, đi theo **release train** (2025.1 với Boot 4.0/4.1).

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
Eureka **không chuyển request**: service tự đăng ký, gửi heartbeat 30 giây/lần; bên gọi cache danh sách. Nó ưu tiên sẵn sàng (**AP**), nên dữ liệu có thể cũ hàng chục giây.

```mermaid
flowchart TD
  O["order-service"] -->|"heartbeat 30 s"| E["Eureka registry"]
  E -->|"tải mỗi 30 s"| L["LoadBalancer cache 35 s"]
  G["Gateway lb://order-service"] --> L
  L -->|"round robin"| O
```

### Instance chết và self-preservation
Lab: `kill -9` một instance, trong 200 giây có **98/194** request lỗi. Heartbeat tụt dưới 85% nên Eureka vào **self-preservation**, không xoá instance chết.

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

## 1. Vấn đề

`payment-service` gọi 6 instance `order-service` qua danh sách `host:port` viết cứng. Autoscale thêm 2 instance thì chúng không nhận request nào. Một instance chết vẫn nhận **1/6** lượt gọi.

## 2. Ý chính

Địa chỉ và cấu hình đổi liên tục, nên cần một nguồn sự thật chung. Nguồn đó luôn trễ vài giây tới vài chục giây: instance crash không kịp báo, nó chỉ biến mất sau một chu kỳ kiểm tra.

| Việc | Nền tảng làm | Thư viện làm |
| --- | --- | --- |
| **Service discovery** (tên → instance sống) | Kubernetes Service + DNS, Consul DNS | Eureka |
| **Cấu hình tập trung** | ConfigMap, Secret | Config Server |
| **Gateway** (cửa vào: xác thực, rate limit, route) | Ingress, Gateway API, Envoy | Spring Cloud Gateway |
| **Chịu lỗi** | service mesh (Istio, Linkerd) | Resilience4j |

### 2.1 Chọn nền tảng hay thư viện?

| Chọn | Dùng khi | Không dùng khi |
| --- | --- | --- |
| Nền tảng (K8s Service, ConfigMap) | đã chạy Kubernetes, nhiều ngôn ngữ | chạy VM, không ai vận hành |
| Thư viện (Eureka, Config Server) | VM hoặc bare metal, toàn Java | đã có Kubernetes: thành hai hệ discovery |
| Spring Cloud Gateway | route, filter theo logic Java | chỉ cần TLS và route theo path: Ingress đủ |
| Circuit breaker trong app | cần fallback theo nghiệp vụ | mesh đã ngắt mạch, không cần fallback riêng |

### 2.2 Vì sao instance chết vẫn nhận request?

- Eureka chỉ biết instance chết khi **thiếu heartbeat**: lease hết sau 90 giây, quét xoá mỗi 60 giây.
- Mất 1/2 instance làm heartbeat còn 50%, dưới ngưỡng 85%: **self-preservation** bật, Eureka ngừng xoá.
- Gateway cache registry 30 giây, LoadBalancer cache thêm 35 giây.

Quy tắc: một việc một hệ; discovery không thay timeout và retry; đổi cấu hình lúc chạy là thay đổi production, phải review và có canary.

## 3. Trong Java

```properties
# order-service: lấy cấu hình lúc khởi động, đăng ký vào Eureka
spring.application.name=order-service
spring.config.import=optional:configserver:http://config:8888
eureka.client.service-url.defaultZone=http://localhost:18761/eureka

# gateway: route theo tên service, retry khi instance chết
spring.cloud.gateway.server.webflux.routes[0].id=orders
spring.cloud.gateway.server.webflux.routes[0].uri=lb://order-service
spring.cloud.gateway.server.webflux.routes[0].predicates[0]=Path=/orders/**
spring.cloud.gateway.server.webflux.routes[0].filters[0]=Retry=2
spring.cloud.gateway.server.webflux.httpclient.connect-timeout=500
spring.cloud.gateway.server.webflux.httpclient.response-timeout=2s
# kill -9 một instance: ok=40 fail=0
```

Gọi service khác từ code: `RestClient.Builder` phải có `@LoadBalanced`, thiếu thì `http://order-service` bị tra DNS và ném `UnknownHostException`. Ngôn ngữ khác: Go và Node.js thường dựa vào DNS của Kubernetes hoặc client Consul.

## 4. Làm việc với AI

**Giao cho AI:** khung route gateway, chuyển prefix cũ sang mới, script gọi liên tục để đếm lỗi khi `kill -9` một instance.

**Tự kiểm trong code AI viết:**

- [ ] Phiên bản Spring Cloud khớp dòng Boot (2025.1 cho Boot 4.0/4.1).
- [ ] Prefix là `spring.cloud.gateway.server.webflux.*` hoặc `.webmvc.*`, không phải `spring.cloud.gateway.routes`.
- [ ] `Retry` chỉ cho GET hoặc endpoint có idempotency key, và chỉ ở một tầng.
- [ ] Gateway có connect và response timeout.
- [ ] Filter của gateway WebFlux không gọi JDBC hay `block()`.

## 5. Bài tập

### Bài 1: Duyệt cấu hình gateway

AI viết, kèm mô tả "chịu lỗi tốt: retry mọi request 3 lần, kiểm quota trong filter":

```properties
spring.cloud.gateway.routes[0].uri=lb://payment-service
spring.cloud.gateway.routes[0].predicates[0]=Path=/api/payments/**
spring.cloud.gateway.routes[0].filters[0].name=Retry
spring.cloud.gateway.routes[0].filters[0].args.retries=3
spring.cloud.gateway.routes[0].filters[0].args.methods=GET,POST
# QuotaFilter: đọc quota bằng JdbcTemplate
spring.cloud.gateway.routes[0].filters[1]=QuotaFilter
```

Tìm lỗi và sửa.

::::deep[Lời giải Bài 1]
- **Retry `POST /api/payments`**: request có thể đã trừ tiền rồi mới mất kết nối, gửi lại là trừ hai lần. Chỉ retry GET, hoặc bắt buộc idempotency key.
- **`QuotaFilter` gọi JDBC trên event loop**: vài request chậm là chiếm hết thread `reactor-http-nio-*`, mọi route đứng. Dùng `RequestRateLimiter` với Redis reactive, hoặc chuyển sang Gateway Server MVC.
- **Prefix cũ**: từ 2025.0 dùng `spring.cloud.gateway.server.webflux.routes`.
::::

### Bài 2: Instance chết vẫn nhận request

Eureka, hai instance `order-service`, gateway route `lb://order-service`, chưa có `Retry`. `kill -9` một instance, gọi mỗi giây trong 200 giây: `ok=96 fail=98`, Eureka UI báo EMERGENCY. Chẩn đoán và sửa để người dùng không thấy lỗi mà không chờ Eureka.

::::deep[Lời giải Bài 2]
Chẩn đoán theo mục 2.2: thiếu heartbeat mới biết chết, self-preservation chặn việc xoá, thêm hai tầng cache.

Sửa phía bên gọi: `Retry=2` cho GET cộng connect timeout ngắn (500 ms). Mỗi lần thử đi lại qua load balancer, round robin chọn instance còn sống: chạy lại được `ok=40 fail=0` dù instance chết vẫn trong registry. Chạy trên Kubernetes thì readiness fail là pod bị gỡ ngay, và có thể bỏ Eureka.
::::

## Tóm tắt

- Bốn việc: discovery, cấu hình chung, gateway, chịu lỗi; mỗi việc đặt ở nền tảng hoặc thư viện.
- Danh bạ luôn trễ: bên gọi cần timeout và retry.
- Retry chỉ cho request idempotent, và chỉ ở một tầng.
- Thiếu `@LoadBalanced` là `UnknownHostException`.
- Trên Kubernetes thường bỏ Eureka, không chạy hai hệ discovery.

Đọc thêm: [Timeout, retry và circuit breaker](/posts/timeout-retry-va-circuit-breaker).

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
