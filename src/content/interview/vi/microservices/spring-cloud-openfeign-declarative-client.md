---
title: "OpenFeign là gì? Khai báo Feign client để gọi service khác thế nào?"
level: mid
access: pro
order: 230
subtopic: communication
tags: [openfeign, spring-cloud, http-client]
posts: [spring-cloud-config-discovery-gateway]
related: [resttemplate-vs-webclient-vs-restclient, service-discovery-eureka-vs-kubernetes, spring-cloud-loadbalancer-resilience4j-annotations]
quiz:
  question: "Team bắt đầu một service mới và cần client HTTP kiểu khai báo interface. Theo tài liệu Spring Cloud OpenFeign hiện nay, nên chọn gì?"
  options:
    - "OpenFeign, vì nó sắp có thêm nhiều tính năng mới"
    - "Tự viết proxy bằng `java.lang.reflect.Proxy`"
    - "HTTP interface của Spring; OpenFeign đã feature-complete"
    - "Không có lựa chọn nào khác ngoài OpenFeign"
  answer: 2
  why: "Tài liệu Spring Cloud OpenFeign ghi dự án đã feature-complete, không thêm tính năng mới, và đề nghị chuyển sang Spring HTTP Service Clients (HTTP interface). Code Feign cũ vẫn chạy."
  wrong:
    - "Ngược lại: dự án đã feature-complete nên không thêm tính năng mới."
    - "Spring đã có sẵn HTTP interface làm đúng việc này, không cần tự viết proxy."
    - "HTTP interface của Spring Framework là lựa chọn thay thế chính thức."
---

## Trả lời ngắn

OpenFeign cho bạn gọi REST API bằng cách **khai báo một interface**: gắn `@FeignClient` và annotation Spring MVC, Spring sinh phần gọi HTTP. Tên client còn dùng để tìm instance qua load balancer.

| | OpenFeign | HTTP interface |
|---|---|---|
| Annotation | `@FeignClient`, `@GetMapping` | `@GetExchange` |
| Thuộc về | Spring Cloud | Spring Framework |
| Trạng thái | Feature-complete | Hướng cho code mới |

**3 ý phải nói:**

1. Khai báo interface, không viết code HTTP.
2. Tên client nối với load balancer.
3. Code mới: cân nhắc HTTP interface.

## 1. Code trông thế nào?

```java
@SpringBootApplication
@EnableFeignClients
public class Application { }

@FeignClient("inventory")
public interface InventoryClient {
    @GetMapping("/stock/{sku}")
    Stock getStock(@PathVariable("sku") String sku);
}
```

Service khác inject `InventoryClient` và gọi như một bean thường.

## 2. Feign tìm địa chỉ service thế nào?

Tên `inventory` được đưa cho Spring Cloud LoadBalancer để chọn một instance. Muốn gọi địa chỉ cố định thì thêm thuộc tính `url`.

## 3. Timeout và lỗi xử lý ra sao?

```yaml
spring:
  cloud:
    openfeign:
      client:
        config:
          inventory:
            connectTimeout: 2000
            readTimeout: 3000
```

Bật `spring.cloud.openfeign.circuitbreaker.enabled=true` thì dùng được `fallback` trong `@FeignClient`.

## Câu hỏi nối tiếp

- **Có phải bỏ Feign ngay không?** Không. Code cũ vẫn chạy; chỉ là không có tính năng mới.
- **HTTP interface khác gì?** Cũng là interface, gắn `@GetExchange`, chạy trên `RestClient` hoặc `WebClient`.
- **Bẫy:** "Gọi Feign giống gọi method local." Đó vẫn là lời gọi mạng: phải đặt timeout và chịu được lỗi.
