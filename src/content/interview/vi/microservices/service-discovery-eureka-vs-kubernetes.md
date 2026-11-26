---
title: "Service discovery hoạt động thế nào? Eureka khác Kubernetes Service ra sao?"
level: mid
access: pro
order: 40
tags: [service-discovery, eureka, kubernetes, spring-cloud]
posts: [microservices-ranh-gioi-service, spring-cloud-config-discovery-gateway]
related: [api-gateway-spring-cloud-gateway, spring-cloud-config-runtime-refresh, timeout-retry-backoff-jitter]
---

## Trả lời ngắn

Service discovery giúp service tìm địa chỉ các instance đang sống của service khác, vì IP đổi liên tục khi scale và restart. Client-side (Eureka, Consul): bên gọi tải danh bạ về và tự chọn instance. Server-side (Kubernetes Service, load balancer): gọi một tên cố định, hạ tầng chọn instance. Trên Kubernetes thường không cần Eureka nữa.

## Giải thích sâu

### Eureka

Eureka chỉ là danh bạ, không chuyển request. Service tự đăng ký, heartbeat 30 giây/lần; không có heartbeat trong 90 giây thì lease hết hạn. Bên gọi cache registry (làm mới ~30 giây) và chọn instance qua Spring Cloud LoadBalancer. Eureka ưu tiên availability (AP): các server sao chép bất đồng bộ, dữ liệu có thể cũ; nếu số heartbeat tụt dưới 85% kỳ vọng, nó vào **self-preservation** và không xoá ai.

```java
@Bean @LoadBalanced
RestClient.Builder restClientBuilder() { return RestClient.builder(); }
// http://order-service/orders -> interceptor thay bằng IP:port một instance
```

Thiếu `@LoadBalanced` thì `order-service` bị tra DNS như hostname thường → `UnknownHostException`.

### Vì sao instance crash mà vài phút sau vẫn lỗi?

Crash không huỷ đăng ký: 90 giây lease + cache server + cache client/LoadBalancer ~30 giây, cộng self-preservation, nên request vẫn rơi vào instance chết. Sửa ở bên gọi: connect timeout ngắn và retry sang instance khác (chỉ cho request idempotent), health check Actuator, graceful shutdown để huỷ đăng ký khi tắt.

### Trên Kubernetes

Service + DNS đã làm discovery và load balancing; readiness probe gỡ pod lỗi khỏi endpoint gần như tức thì. Giữ hai hệ discovery song song chỉ thêm chỗ sai lệch. Eureka/Consul còn hữu ích khi hệ thống trộn VM và cluster trong giai đoạn chuyển.

## Mẹo trả lời / Câu hỏi nối tiếp

- Hỏi tiếp: "Client-side load balancing có lợi gì?" → bỏ một hop, chọn instance theo zone, retry sang instance khác.
- Ý Senior: discovery luôn có độ trễ; resilience phải nằm ở bên gọi (timeout, retry, circuit breaker), không trông vào danh bạ chính xác.
- Biết các thành phần cũ đã ngừng: Ribbon thay bằng Spring Cloud LoadBalancer.
- **Hiểu lầm thường gặp:** Eureka là load balancer hay proxy. Nó chỉ trả danh sách, request đi thẳng từ client tới instance.
