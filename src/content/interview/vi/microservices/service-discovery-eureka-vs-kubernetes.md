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
---

## Trả lời ngắn

**Service discovery** giúp service tìm các instance **đang sống** của service khác khi IP đổi liên tục. **Client-side** (Eureka, Consul): bên gọi tải danh bạ và **tự chọn instance**; **server-side** (Kubernetes Service): gọi **tên cố định**, hạ tầng chọn; trên Kubernetes thường **không cần Eureka**.

```mermaid
flowchart TD
  C["Bên gọi"] -->|"client-side"| E["Eureka: tải danh bạ"]
  E -->|"tự chọn instance"| I["Instance đang sống"]
  C -->|"server-side"| K["Kubernetes Service, tên cố định"]
  K -->|"hạ tầng chọn pod"| I
```

**3 ý phải nói:**

1. Discovery tìm **instance đang sống** khi IP đổi: **client-side** (Eureka, bên gọi tự chọn) hoặc **server-side** (Kubernetes Service, load balancer).
2. **Eureka** là danh bạ AP: heartbeat **30 giây**, lease **90 giây**; danh bạ luôn trễ nên **resilience nằm ở bên gọi**.
3. Trên Kubernetes dùng **Service + DNS + readiness probe**, **bỏ Eureka**; Eureka/Consul còn hữu ích khi trộn VM và cluster.

## 1. Eureka hoạt động thế nào?

- Chỉ là **danh bạ**, không chuyển request.
- Service tự đăng ký, **heartbeat 30 giây/lần**; không có heartbeat trong **90 giây** thì lease hết hạn.
- Bên gọi **cache registry** (làm mới ~30 giây), chọn instance qua **Spring Cloud LoadBalancer**.
- Ưu tiên **availability (AP)**: server sao chép bất đồng bộ; heartbeat tụt dưới **85%** kỳ vọng thì vào **self-preservation**, không xoá ai.

```java
@Bean @LoadBalanced
RestClient.Builder restClientBuilder() { return RestClient.builder(); }
// http://order-service/orders → interceptor thay bằng IP:port một instance
```

Thiếu `@LoadBalanced` thì `order-service` bị tra DNS như hostname thường → **`UnknownHostException`**.

## 2. Vì sao instance crash mà vài phút sau vẫn lỗi?

- Crash **không huỷ đăng ký**: 90 giây lease + cache server + cache client/LoadBalancer ~30 giây, cộng self-preservation.
- Sửa ở **bên gọi**: connect timeout ngắn, **retry sang instance khác** (chỉ cho request idempotent), health check Actuator, **graceful shutdown** để huỷ đăng ký khi tắt.

## 3. Trên Kubernetes thì sao?

**Service + DNS** đã làm discovery và load balancing, readiness probe gỡ pod lỗi gần như tức thì, nên thêm Eureka chỉ tạo hai danh bạ dễ lệch nhau. Eureka/Consul còn hữu ích khi **trộn VM và cluster** trong giai đoạn chuyển. Đường đi từ tên DNS tới pod ở câu [Service discovery trong Kubernetes](/interview/devops/kubernetes-service-discovery-dns/).

## Câu hỏi nối tiếp

- **Client-side load balancing có lợi gì?** Bỏ một hop, chọn instance theo zone, retry sang instance khác.
- **Ribbon còn dùng không?** Không, đã ngừng; thay bằng Spring Cloud LoadBalancer.
- **Bẫy:** "Eureka là load balancer hay proxy." Nó chỉ trả danh sách; request đi thẳng từ client tới instance.

::::deep[Self-preservation và vì sao Eureka chọn AP]
Khi mạng giữa Eureka server và nhiều instance chập chờn, heartbeat tụt mạnh dù instance vẫn sống. Nếu xoá hết, client sẽ không gọi được ai. Self-preservation chọn **giữ danh bạ có thể cũ** thay vì danh bạ trống: thà gọi nhầm instance chết (bên gọi retry được) còn hơn không có instance nào. Đây là lý do resilience ở bên gọi là bắt buộc.
::::

::::deep[So nhanh client-side và server-side discovery]
| Tiêu chí | Client-side (Eureka + Spring Cloud LoadBalancer) | Server-side (Kubernetes Service, ALB) |
|---|---|---|
| Ai chọn instance | Thư viện trong bên gọi | Hạ tầng đứng giữa |
| Số hop | Gọi thẳng instance | Thêm một hop (với kube-proxy thì gần như không thêm) |
| Đa ngôn ngữ | Mỗi ngôn ngữ cần client riêng | Bên gọi chỉ cần một tên DNS |
| Tuỳ biến | Chọn theo zone, retry sang instance khác dễ | Phụ thuộc khả năng của LB/mesh |

Xu hướng hiện nay nghiêng về server-side vì Kubernetes có sẵn; khi cần thuật toán tinh hơn (least request, retry theo instance) thì dùng service mesh thay vì quay lại client-side.
::::
