---
title: "Service discovery hoạt động thế nào? Eureka khác Kubernetes Service ra sao?"
level: mid
access: pro
order: 220
subtopic: communication
tags: [service-discovery, eureka, kubernetes, spring-cloud]
posts: [microservices-ranh-gioi-service, spring-cloud-config-discovery-gateway]
related: [api-gateway-spring-cloud-gateway, spring-cloud-config-runtime-refresh, timeout-retry-backoff-jitter, kubernetes-service-discovery-dns]
quiz:
  question: "Hệ thống chạy hoàn toàn trên Kubernetes. Có nên thêm Eureka để các service tìm nhau không?"
  options:
    - "Thường không: gọi tên Service, Kubernetes chọn pod đã qua readiness"
    - "Có, vì Kubernetes không biết pod nào sẵn sàng nhận request"
    - "Có, vì không có Eureka thì gọi tên service không được chia tải"
    - "Có, vì IP pod cố định nên cần Eureka ghi nhớ từng IP"
  answer: 0
  why: "Kubernetes Service + DNS + readiness probe đã là service discovery phía server: gọi tên cố định, hạ tầng chọn pod sống. Eureka chỉ còn đáng khi trộn VM với cluster."
  wrong:
    - "Kubernetes biết qua readiness probe: pod chưa ready bị loại khỏi danh sách endpoint của Service."
    - "Service của Kubernetes tự chia kết nối giữa các pod ready phía sau, không cần Eureka."
    - "IP pod đổi mỗi lần pod được tạo lại. Chính vì vậy mới gọi tên Service cố định thay vì IP."
---

## Trả lời ngắn

**Service discovery** giúp tìm instance **đang sống** khi IP đổi liên tục. **Eureka**: bên gọi tải danh bạ rồi **tự chọn**. **Kubernetes Service**: gọi **tên cố định**, hạ tầng chọn pod; nên thường **không cần Eureka**.

```mermaid
flowchart TD
  C["Bên gọi"] -->|"client-side"| E["Eureka: tải danh bạ"]
  E -->|"tự chọn instance"| I["Instance đang sống"]
  C -->|"server-side"| K["Kubernetes Service, tên cố định"]
  K -->|"hạ tầng chọn pod"| I
```

**3 ý phải nói:**

1. Eureka chỉ là danh bạ, luôn trễ.
2. Bên gọi cần timeout và retry.
3. Trên Kubernetes bỏ Eureka.

## 1. Eureka hoạt động thế nào?

Giống danh bạ điện thoại in sẵn: tra nhanh, nhưng ai đổi số hay chuyển đi thì danh bạ chưa kịp sửa.

- Service tự đăng ký, gửi heartbeat **30 giây** một lần; im **90 giây** thì bị xoá.
- Bên gọi cache danh bạ, chọn instance qua **Spring Cloud LoadBalancer**.

```java
@Bean @LoadBalanced
RestClient.Builder restClientBuilder() { return RestClient.builder(); }
// http://order-service/orders → thay bằng IP:port của một instance
```

Thiếu `@LoadBalanced` thì `order-service` bị tra DNS như hostname thường: `UnknownHostException`.

## 2. Instance crash mà vài phút sau vẫn lỗi?

- Crash không tự huỷ đăng ký: 90 giây lease cộng các lớp cache, có khi vài phút.
- Sửa ở **bên gọi**: connect timeout ngắn, retry sang instance khác (chỉ request idempotent), tắt máy êm (graceful shutdown) để huỷ đăng ký.

## 3. Trên Kubernetes thì sao?

**Service + DNS** đã tìm và chia tải; **readiness probe** gỡ pod lỗi sau vài lần probe trượt (cỡ chục giây). Thêm Eureka chỉ tạo hai danh bạ dễ lệch nhau. Eureka còn đáng khi trộn VM với cluster.

## Câu hỏi nối tiếp

- **Ribbon còn dùng không?** Không, đã ngừng; thay bằng Spring Cloud LoadBalancer.
- **Chia tải phía client có lợi gì?** Bớt một hop, chọn instance theo zone, retry sang instance khác.
- **Bẫy:** "Eureka là load balancer hay proxy." Nó chỉ trả danh sách; request đi thẳng từ client tới instance.
