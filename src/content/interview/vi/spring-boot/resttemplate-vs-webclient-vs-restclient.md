---
title: "RestTemplate, WebClient và RestClient khác nhau thế nào? Nên dùng cái nào?"
level: mid
access: pro
order: 400
subtopic: web-mvc
tags: [restclient, webclient, resttemplate]
posts: [spring-mvc-dispatcherservlet-va-view]
related: [spring-mvc-vs-webflux-when-to-use, spring-boot-embedded-tomcat-thread-per-request]
quiz:
  question: "App mới dùng Spring Boot 3.2, Spring MVC và JPA. Cần gọi một REST API của service khác theo kiểu đồng bộ. Nên chọn client nào?"
  options:
    - "`RestTemplate`, vì nó là client duy nhất chạy đồng bộ"
    - "`WebClient` rồi gọi `.block()`, vì nó luôn nhanh hơn"
    - "`RestClient`: đồng bộ, API fluent, không cần thêm WebFlux"
    - "Tự viết bằng `HttpURLConnection` cho nhẹ"
  answer: 2
  why: "`RestClient` có từ Spring Framework 6.1 (Boot 3.2): chạy đồng bộ như `RestTemplate` nhưng API fluent như `WebClient`. Đây là lựa chọn cho code mới trong app Spring MVC."
  wrong:
    - "`RestClient` cũng chạy đồng bộ, còn `RestTemplate` không có thêm tính năng mới và đã deprecated từ Spring 7.1."
    - "`.block()` vẫn giữ một thread chờ như client đồng bộ, lại phải kéo thêm thư viện WebFlux."
    - "Tự viết thì mất chuyển JSON, xử lý lỗi và interceptor mà Spring đã có sẵn."
---

## Trả lời ngắn

Cả ba đều gọi HTTP sang service khác. App Spring MVC viết mới thì dùng `RestClient`. `WebClient` dành cho code reactive, còn `RestTemplate` đã deprecated từ Spring 7.1.

| | RestTemplate | WebClient | RestClient |
|---|---|---|---|
| Kiểu | Blocking | Non-blocking | Blocking |
| API | Template method | Fluent | Fluent |
| Có từ | Spring 3 | Spring 5 | Spring 6.1 |

**3 ý phải nói:**

1. App MVC mới: dùng `RestClient`.
2. `WebClient` cho WebFlux hoặc streaming.
3. Luôn tự đặt timeout.

## 1. Gọi API thanh toán bằng `RestClient`

Trước khi giao hàng, service đơn hàng hỏi API thanh toán xem giao dịch đã xong chưa. Thread đứng chờ, rồi nhận về object `Payment` đã chuyển sẵn từ JSON:

```java
RestClient client = RestClient.builder().baseUrl("https://api.pay.example").build();

Payment payment = client.get()
    .uri("/payments/{id}", id)
    .retrieve()
    .body(Payment.class);
```

API trả 4xx hoặc 5xx thì đoạn này ném exception; đổi cách xử lý bằng `.onStatus(...)`.

## 2. `WebClient` hợp với WebFlux và streaming

`WebClient` không giữ thread trong lúc chờ response. Chọn nó khi app chạy WebFlux, nhận dữ liệu dạng stream hoặc gọi nhiều API song song. App MVC gọi `.block()` cũng được, nhưng thread lại đứng chờ như thường và phải thêm thư viện `spring-webflux`.

## 3. `RestTemplate` sẽ bị xoá ở Spring 8

Spring Framework 7.1 đánh dấu nó `@Deprecated` và dự kiến xoá ở bản 8.0. Code cũ vẫn chạy, nhưng nên chuyển dần: `RestClient.create(restTemplate)` tạo client mới từ cấu hình đang có.

## Câu hỏi nối tiếp

- **Vì sao phải đặt timeout?** API bên kia treo thì thread của bạn chờ mãi. Đặt cả connect và read timeout.
- **HTTP interface là gì?** Một interface có method gắn `@GetExchange`; Spring sinh client chạy trên `RestClient` hoặc `WebClient`.
- **Bẫy:** Chọn `WebClient` cho app MVC vì nghĩ nó nhanh hơn. Đã gọi `.block()` thì mỗi request vẫn giữ một thread, y như `RestClient`.
