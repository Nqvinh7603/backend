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

Spring Cloud Config đọc cấu hình từ Git và phát cho các service; client nạp lại lúc chạy, không cần restart. Muốn an toàn: review, validate, rồi refresh theo đợt.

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

## 1. `/actuator/refresh` gắn giá trị mới vào bean đang chạy

Mức giảm giá đổi từ 20 lên 30 bằng một commit vào repo cấu hình. Config Server đọc được ngay, nhưng các service đang chạy vẫn dùng 20 cho tới khi có lệnh gọi `/actuator/refresh`. Lúc đó Spring gọi setter của bean này với giá trị mới:

```java
@ConfigurationProperties("pricing") @Validated
public class PricingProps {                        // class có setter; record không refresh được
    @Min(0) @Max(50) private int discountPercent;  // 80 → lỗi validate
    public int getDiscountPercent() { return discountPercent; }
    public void setDiscountPercent(int v) { this.discountPercent = v; }
}
```

Record nhận giá trị qua constructor nên không gắn lại được. Bean có `@RefreshScope` thì được tạo lại ở lần dùng kế tiếp.

## 2. Refresh vài instance trước khi tới đủ 50

Gọi refresh trên hai, ba instance và xem metric. Ổn thì làm tiếp từng đợt, có vấn đề thì revert commit rồi refresh lại. Spring Cloud Bus gửi lệnh refresh tới mọi instance qua Kafka hoặc RabbitMQ; tiện, nhưng một giá trị sai cũng tới cả 50 cùng lúc.

Port, DataSource và kích thước pool vẫn cần restart. Mật khẩu thì để ở Vault, đừng commit vào Git.

## 3. Các thành phần Spring Cloud hay dùng

| Vấn đề | Thành phần |
|---|---|
| Cấu hình tập trung | Spring Cloud Config |
| Cửa vào | Spring Cloud Gateway |
| Chia tải phía client | Spring Cloud LoadBalancer |
| Chịu lỗi | CircuitBreaker + Resilience4j |

Ribbon, Hystrix và Zuul 1 đã ngừng phát triển, dự án mới đừng dùng.

## Câu hỏi nối tiếp

- **Trên Kubernetes còn cần Config Server?** Thường thay bằng ConfigMap, Secret; vẫn giữ Gateway, Resilience4j.
- **Feature flag để trong Config Server?** Nên dùng hệ chuyên dụng như Unleash, vì flag đổi thường xuyên và cần bật theo user.
- **Bẫy:** Gắn `@RefreshScope` lên connection pool rồi refresh lúc đang có tải thì pool cũ bị đóng, query đang chạy có thể lỗi.
