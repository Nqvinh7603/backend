---
title: "Spring Cloud gồm những thành phần nào, và đổi cấu hình lúc chạy cho nhiều service thế nào cho an toàn?"
level: mid
access: pro
order: 60
tags: [spring-cloud, config-server, configuration]
posts: [spring-cloud-config-discovery-gateway]
related: [service-discovery-eureka-vs-kubernetes, api-gateway-spring-cloud-gateway]
---

## Trả lời ngắn

Spring Cloud là bộ thư viện trên Spring Boot: Config (cấu hình tập trung), Eureka/Consul (discovery), LoadBalancer, Gateway, OpenFeign hoặc HTTP interface (gọi service), CircuitBreaker với Resilience4j; tracing nay là Micrometer Tracing. Đổi cấu hình an toàn: Config Server đọc Git có review, client refresh bean qua `/actuator/refresh` hoặc Spring Cloud Bus, refresh theo đợt và validate để giá trị sai bị từ chối.

## Giải thích sâu

### Thành phần và hiện trạng

| Vấn đề | Thành phần |
|---|---|
| Cấu hình tập trung | Spring Cloud Config |
| Discovery | Eureka, Consul, Kubernetes |
| Chia tải phía client | Spring Cloud LoadBalancer |
| Cửa vào | Spring Cloud Gateway |
| Gọi service | OpenFeign, `@HttpExchange` |
| Chịu lỗi | Spring Cloud CircuitBreaker + Resilience4j |

Ribbon, Hystrix, Zuul 1 đã ngừng. Spring Cloud đi theo release train khớp với Boot (2025.1 "Oakwood" cho Boot 4.0/4.1, 2026.0 "Paddington" cho Boot 4.2 từ 11/2026). Trên Kubernetes, ConfigMap/Secret (kèm External Secrets hoặc Vault) thường thay Config Server.

### Refresh an toàn

```java
@ConfigurationProperties("pricing") @Validated
public record PricingProps(@Min(0) @Max(50) int discountPercent) {}
```

- Nguồn cấu hình là Git: có review, lịch sử, rollback.
- `@ConfigurationProperties` được rebind khi refresh; bean `@RefreshScope` bị tạo lại ở lần dùng kế tiếp.
- Bus (Kafka/RabbitMQ) broadcast refresh; nên refresh canary một nhóm trước.
- Biết giới hạn: DataSource, port server, kích thước pool thường cần restart.
- Secret ở Vault, không ở Git. Config Server chạy nhiều bản; client `fail-fast` + retry khi khởi động.

## Mẹo trả lời / Câu hỏi nối tiếp

- Hỏi tiếp: "Feature flag có nên để trong Config Server?" → flag đổi thường xuyên, cần target theo user; dùng hệ chuyên dụng (Unleash, LaunchDarkly).
- Ý Senior: refresh lúc chạy là thay đổi production; cần audit, canary và metric để biết lúc nào giá trị mới có hiệu lực.
- Nêu khi nào nên bỏ Spring Cloud trên Kubernetes và khi nào vẫn giữ (Gateway, Resilience4j).
- **Hiểu lầm thường gặp:** `@RefreshScope` đổi được mọi thứ không cần restart. Bean hạ tầng như connection pool không tự khởi tạo lại an toàn.
