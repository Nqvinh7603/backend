---
title: "Spring Cloud gồm những thành phần nào, và đổi cấu hình lúc chạy cho nhiều service thế nào cho an toàn?"
level: mid
access: pro
order: 240
subtopic: communication
tags: [spring-cloud, config-server, configuration]
posts: [spring-cloud-config-discovery-gateway]
related: [service-discovery-eureka-vs-kubernetes, api-gateway-spring-cloud-gateway]
quiz:
  question: "Cần đổi một ngưỡng cấu hình cho 50 instance đang chạy qua Spring Cloud Config. Cách nào an toàn nhất?"
  options:
    - "Sửa thẳng trên Config Server rồi broadcast Bus tới tất cả cùng lúc"
    - "Sửa qua Git có review, `@Validated`, refresh canary theo đợt"
    - "SSH vào từng máy sửa `application.yml` rồi restart dần"
    - "Đặt mọi bean vào `@RefreshScope` để refresh không bao giờ lỗi"
  answer: 1
  why: "Git có review, validate và refresh theo đợt giúp một giá trị sai chỉ chạm vài instance và quay lui được. Broadcast cùng lúc đẩy giá trị sai tới cả 50 instance một lượt."
---

## Trả lời ngắn

**Spring Cloud** là bộ thư viện trên Spring Boot: **Config**, discovery, **LoadBalancer**, **Gateway**, OpenFeign/HTTP interface, **CircuitBreaker** với Resilience4j. Đổi cấu hình an toàn: Config Server đọc **Git có review**, client refresh qua `/actuator/refresh` hoặc **Spring Cloud Bus**, **validate** và refresh **theo đợt**.

```mermaid
flowchart TD
  G["Git có review"] --> S["Config Server"]
  S -->|"Bus hoặc /actuator/refresh"| C["Client instance"]
  C --> V["Validate: sai thì từ chối"]
  V --> R["Rebind, tạo lại @RefreshScope"]
```

**3 ý phải nói:**

1. Spring Cloud gồm **Config, discovery, LoadBalancer, Gateway, OpenFeign/HTTP interface, CircuitBreaker**; **Ribbon, Hystrix, Zuul 1 đã ngừng**.
2. Refresh lúc chạy: `@ConfigurationProperties` được **rebind**, bean `@RefreshScope` **tạo lại**; **Bus** broadcast tới mọi instance.
3. An toàn: **Git có review**, **`@Validated`**, refresh **canary theo đợt**, secret ở **Vault**; DataSource, port, pool vẫn cần restart.

## 1. Thành phần nào giải vấn đề nào?

| Vấn đề | Thành phần |
|---|---|
| Cấu hình tập trung | Spring Cloud Config |
| Discovery | Eureka, Consul, Kubernetes |
| Chia tải phía client | Spring Cloud LoadBalancer |
| Cửa vào | Spring Cloud Gateway |
| Gọi service | OpenFeign, `@HttpExchange` |
| Chịu lỗi | Spring Cloud CircuitBreaker + Resilience4j |

**Ribbon, Hystrix, Zuul 1 đã ngừng.** Trên Kubernetes, ConfigMap/Secret (kèm External Secrets hoặc Vault) thường thay Config Server.

## 2. Refresh lúc chạy hoạt động thế nào?

```java
@ConfigurationProperties("pricing") @Validated
public record PricingProps(@Min(0) @Max(50) int discountPercent) {}  // 80 → bị từ chối
```

- `@ConfigurationProperties` được **rebind** khi refresh.
- Bean `@RefreshScope` bị **tạo lại** ở lần dùng kế tiếp.
- **Bus** (Kafka/RabbitMQ) broadcast refresh tới mọi instance.

## 3. Làm sao refresh an toàn?

- Nguồn cấu hình là **Git**: có review, lịch sử, rollback.
- **Canary**: refresh một nhóm trước, xem metric, rồi mới tới phần còn lại.
- **Secret ở Vault**, không ở Git.
- Config Server chạy **nhiều bản**; client `fail-fast` + retry khi khởi động.
- Biết giới hạn: **DataSource, port server, kích thước pool** thường cần restart.

## Câu hỏi nối tiếp

- **Feature flag có nên để trong Config Server?** Flag đổi thường xuyên và cần target theo user; dùng hệ chuyên dụng (Unleash, LaunchDarkly).
- **Trên Kubernetes còn giữ Spring Cloud không?** Bỏ Config Server/Eureka được, thường vẫn giữ Gateway và Resilience4j.
- **Bẫy:** "`@RefreshScope` đổi được mọi thứ không cần restart." Bean hạ tầng như connection pool không tự khởi tạo lại an toàn.

::::deep[Release train và audit thay đổi cấu hình]
Spring Cloud đi theo **release train** khớp với Boot: 2025.1 "Oakwood" cho Boot 4.0/4.1, 2026.0 "Paddington" cho Boot 4.2 từ 11/2026. Chọn train theo bảng tương thích chính thức, đừng trộn phiên bản lẻ. Refresh lúc chạy là **một thay đổi production**: cần audit (ai đổi, đổi gì, lúc nào), canary và metric để biết khi nào giá trị mới thật sự có hiệu lực trên từng instance.
::::
