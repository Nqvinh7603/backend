---
title: "Spring Cloud gồm những thành phần nào, và đổi cấu hình lúc chạy cho nhiều service thế nào cho an toàn?"
level: mid
access: pro
order: 260
subtopic: communication
tier: extended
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
  wrong:
    - "Không review, không validate, lại tới cả 50 instance cùng lúc: một giá trị sai là hỏng toàn bộ."
    - "Sửa tay 50 máy dễ lệch nhau, không có lịch sử, và bỏ qua luôn Config Server là nguồn cấu hình chung."
    - "`@RefreshScope` chỉ cho bean được tạo lại với giá trị mới. Giá trị sai vẫn được nạp, nó không validate gì."
---

## Trả lời ngắn

**Spring Cloud Config** đọc cấu hình từ **Git** và phát cho các service; client refresh lúc chạy, không cần restart. Đổi an toàn: **review qua Git**, **validate**, rồi refresh **theo đợt**.

```mermaid
flowchart TD
  G["Git có review"] --> S["Config Server"]
  S -->|"Bus hoặc /actuator/refresh"| C["Client instance"]
  C --> V["Validate: sai thì từ chối"]
  V --> R["Rebind, tạo lại @RefreshScope"]
```

**3 ý phải nói:**

1. Cấu hình nằm trong Git có review.
2. Validate để giá trị sai bị từ chối.
3. Refresh từng đợt, không cùng lúc.

## 1. Refresh lúc chạy hoạt động thế nào?

Giống đổi bảng giá ở chuỗi cửa hàng: in thử ở một cửa hàng, ổn rồi mới phát cho cả chuỗi.

```java
@ConfigurationProperties("pricing") @Validated
public class PricingProps {                        // class có setter; record không refresh được
    @Min(0) @Max(50) private int discountPercent;  // 80 → lỗi validate
    public int getDiscountPercent() { return discountPercent; }
    public void setDiscountPercent(int v) { this.discountPercent = v; }
}
```

- `@ConfigurationProperties` có setter được **gắn lại giá trị mới** khi refresh; record (constructor binding) thì không.
- Bean `@RefreshScope` bị **tạo lại** ở lần dùng kế tiếp.
- **Spring Cloud Bus** (qua Kafka, RabbitMQ) báo refresh tới mọi instance.

## 2. Làm sao refresh an toàn cho 50 instance?

- **Canary**: refresh vài instance trước, xem metric, rồi mới tới phần còn lại. Broadcast cùng lúc đẩy giá trị sai tới cả 50.
- Secret để ở **Vault**, không để trong Git.
- Biết giới hạn: DataSource, port, kích thước pool vẫn cần restart.

## 3. Spring Cloud còn gồm gì?

| Vấn đề | Thành phần |
|---|---|
| Cấu hình tập trung | Spring Cloud Config |
| Cửa vào | Spring Cloud Gateway |
| Chia tải phía client | Spring Cloud LoadBalancer |
| Chịu lỗi | CircuitBreaker + Resilience4j |

Ribbon, Hystrix, Zuul 1 đã ngừng.

## Câu hỏi nối tiếp

- **Trên Kubernetes còn cần Config Server?** Thường thay bằng ConfigMap, Secret; vẫn giữ Gateway, Resilience4j.
- **Feature flag để trong Config Server?** Nên dùng hệ chuyên dụng (Unleash) vì flag đổi thường và cần nhắm theo user.
- **Bẫy:** "`@RefreshScope` đổi được mọi thứ không cần restart." Bean hạ tầng như connection pool không tự khởi tạo lại an toàn.
