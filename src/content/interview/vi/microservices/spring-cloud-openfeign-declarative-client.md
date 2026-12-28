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

OpenFeign cho bạn gọi REST API bằng cách khai báo một interface có `@FeignClient`, Spring sinh phần gọi HTTP. Tên client còn dùng để tìm instance.

| | OpenFeign | HTTP interface |
|---|---|---|
| Annotation | `@FeignClient`, `@GetMapping` | `@GetExchange` |
| Thuộc về | Spring Cloud | Spring Framework |
| Trạng thái | Feature-complete | Hướng cho code mới |

**3 ý phải nói:**

1. Khai báo interface, không viết code HTTP.
2. Tên client nối với load balancer.
3. Code mới: cân nhắc HTTP interface.

## 1. Khai báo Feign client bằng interface

Service đặt hàng cần gọi `GET /stock/{sku}` bên service kho. Với Feign, bạn chỉ viết chữ ký method:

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

`@EnableFeignClients` quét các interface này và tạo bean. Chỗ cần dùng thì inject `InventoryClient` rồi gọi `getStock("A1")`; Feign ghép URL, gửi request và đổi JSON thành `Stock`.

Trong code không có host nào cả. Chữ `inventory` được đưa cho Spring Cloud LoadBalancer để chọn một instance đang chạy. Muốn gọi một địa chỉ cố định, ví dụ API của đối tác, thì thêm thuộc tính `url`.

## 2. Cấu hình timeout và fallback cho Feign

Đặt timeout riêng cho từng client, tính bằng mili giây:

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

Ở đây chờ kết nối tối đa 2 giây, chờ dữ liệu tối đa 3 giây, quá thì ném exception. Muốn trả kết quả dự phòng thay vì lỗi thì khai `fallback` trong `@FeignClient` và bật `spring.cloud.openfeign.circuitbreaker.enabled=true`. Quên bật dòng này thì `fallback` không chạy.

## Câu hỏi nối tiếp

- **Có phải bỏ Feign ngay không?** Không. Code cũ vẫn chạy, chỉ là dự án không thêm tính năng mới. Service mới thì tài liệu của Feign khuyên dùng HTTP interface.
- **HTTP interface khác gì?** Cũng khai báo interface, gắn `@GetExchange`, chạy trên `RestClient` hoặc `WebClient`, không cần Spring Cloud.
- **Bẫy:** `getStock("A1")` nhìn như method local nên dễ bị gọi trong vòng lặp. 100 SKU là 100 request qua mạng, cái nào cũng có thể timeout.
