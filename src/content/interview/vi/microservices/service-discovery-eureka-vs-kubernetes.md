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

Service discovery tìm instance đang sống khi IP đổi liên tục. Với Eureka, bên gọi tải danh bạ rồi tự chọn. Với Kubernetes, bên gọi dùng tên Service cố định, hạ tầng chọn pod.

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

## 1. Lỗi `UnknownHostException` do thiếu `@LoadBalanced`

Lỗi `UnknownHostException: order-service` hay gặp khi tạo `RestClient.Builder` mà quên `@LoadBalanced`: `order-service` bị đem tra DNS như một hostname thường.

```java
@Bean @LoadBalanced
RestClient.Builder restClientBuilder() { return RestClient.builder(); }
// http://order-service/orders → thay bằng IP:port của một instance
```

Có annotation, Spring Cloud LoadBalancer chọn một instance trong danh sách tải từ Eureka rồi thay tên bằng IP. Mỗi service tự đăng ký khi khởi động và gửi heartbeat 30 giây một lần, quá 90 giây là hết hạn.

## 2. Vì sao Eureka vẫn trả về instance đã chết

Process bị kill thì không kịp huỷ đăng ký. Eureka đợi hết 90 giây, cộng thêm cache ở server và ở bên gọi, nên có khi vài phút sau vẫn có request đi vào IP chết.

Chỗ sửa là bên gọi: connect timeout ngắn, lỗi thì thử instance khác, và chỉ thử lại request idempotent. Khi deploy thì tắt êm (graceful shutdown) để instance kịp huỷ đăng ký.

## 3. Service discovery trên Kubernetes

Bên gọi dùng thẳng `http://order-service`. DNS trả về địa chỉ của Service, kết nối được chia cho các pod phía sau. IP pod đổi mỗi lần tạo lại, tên thì giữ nguyên. Pod trượt readiness probe vài lần liền, cỡ vài chục giây, sẽ bị gỡ khỏi danh sách nhận request.

Thêm Eureka là có hai danh bạ dễ lệch nhau. Chỉ giữ khi một phần hệ thống còn trên VM.

## Câu hỏi nối tiếp

- **Ribbon còn dùng không?** Không, đã ngừng; thay bằng Spring Cloud LoadBalancer.
- **Chọn instance ở phía client có lợi gì?** Bớt một hop, ưu tiên được instance cùng zone.
- **Bẫy:** Gọi Eureka là load balancer hay proxy là nhầm vai. Nó chỉ trả danh sách, request đi thẳng từ client tới instance.
