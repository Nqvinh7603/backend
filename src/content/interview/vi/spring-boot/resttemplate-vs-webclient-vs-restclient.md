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
    - "`RestClient` cũng chạy đồng bộ, còn `RestTemplate` chỉ được bảo trì, không thêm tính năng mới."
    - "`.block()` vẫn giữ một thread chờ như client đồng bộ, lại phải kéo thêm thư viện WebFlux."
    - "Tự viết thì mất chuyển JSON, xử lý lỗi và interceptor mà Spring đã có sẵn."
---

## Trả lời ngắn

Cả ba đều gọi HTTP sang service khác. **RestTemplate**: đồng bộ, API cũ, chỉ còn bảo trì. **WebClient**: non-blocking, reactive. **RestClient** (Spring 6.1): đồng bộ, API fluent, hợp cho code mới trong app Spring MVC.

| | RestTemplate | WebClient | RestClient |
|---|---|---|---|
| Kiểu | Blocking | Non-blocking | Blocking |
| API | Template method | Fluent | Fluent |
| Có từ | Spring 3 | Spring 5 | Spring 6.1 |

**3 ý phải nói:**

1. App MVC mới: dùng `RestClient`.
2. `WebClient` cho WebFlux hoặc streaming.
3. Luôn tự đặt timeout.

## 1. Code trông thế nào?

```java
RestClient client = RestClient.builder().baseUrl("https://api.pay.example").build();

Payment payment = client.get()
    .uri("/payments/{id}", id)
    .retrieve()
    .body(Payment.class);
```

Response 4xx/5xx mặc định ném exception; đổi cách xử lý bằng `.onStatus(...)`.

## 2. Khi nào chọn WebClient?

Khi app chạy **WebFlux**, cần streaming hoặc gọi nhiều API song song. Trong app MVC, `WebClient` kèm `.block()` vẫn chạy nhưng phải thêm thư viện `spring-webflux`.

## 3. Có phải bỏ RestTemplate ngay không?

Không. Code cũ vẫn chạy, chỉ là không có tính năng mới. `RestClient.create(restTemplate)` giúp chuyển dần.

## Câu hỏi nối tiếp

- **Vì sao phải đặt timeout?** Không có timeout, một API treo sẽ giữ thread của bạn mãi. Đặt cả connect và read timeout.
- **HTTP interface là gì?** Một interface gắn `@GetExchange`; Spring sinh client chạy trên `RestClient` hoặc `WebClient`.
- **Bẫy:** "`WebClient` luôn nhanh hơn." Gọi `.block()` trong app MVC thì vẫn giữ một thread như `RestClient`.
