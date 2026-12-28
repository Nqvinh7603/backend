---
title: "Spring Security filter chain hoạt động thế nào, và vì sao @RestControllerAdvice không bắt được lỗi token?"
level: mid
access: pro
order: 430
subtopic: spring-security-oauth
tags: [spring-security, filter-chain, jwt]
posts: [spring-security-rest-jwt-resource-server, refresh-token-xoay-vong-va-phan-quyen-spring]
related: [authentication-vs-authorization-401-403, resource-server-jwt-validation-checklist, rbac-abac-permission-checks, servlet-filter-vs-handlerinterceptor]
quiz:
  question: "JWT hết hạn bị filter bảo mật từ chối, nhưng `@RestControllerAdvice` xử lý `JwtException` không bao giờ chạy. Vì sao?"
  options:
    - "Advice thiếu `@Order` ưu tiên cao nhất"
    - "Advice chỉ bắt được checked exception"
    - "Lỗi xảy ra trong filter, trước `DispatcherServlet`, nên MVC không thấy"
    - "Spring Security biến mọi exception thành 500"
  answer: 2
  why: "Filter bảo mật chạy trước `DispatcherServlet`, nên exception chưa tới Spring MVC. Trả 401/403 qua `AuthenticationEntryPoint` và `AccessDeniedHandler`."
  wrong:
    - "`@Order` chỉ xếp thứ tự giữa các advice. Exception không tới MVC thì advice nào cũng không thấy."
    - "Advice bắt được cả checked lẫn unchecked exception, miễn là nó ném ra từ controller."
    - "Spring Security đổi lỗi xác thực thành 401 và lỗi thiếu quyền thành 403, không phải 500."
---

## Trả lời ngắn

Request đi hết chuỗi filter bảo mật rồi mới tới `DispatcherServlet`. Token hỏng bị chặn ngay trong filter nên `@RestControllerAdvice` không hề thấy.

```mermaid
flowchart TD
  C["Servlet container"] --> P["DelegatingFilterProxy<br/>→ FilterChainProxy"]
  P --> S["SecurityFilterChain khớp URL"]
  S --> F["CORS, CSRF, Bearer token"]
  F --> X["ExceptionTranslationFilter<br/>AuthorizationFilter"]
  X --> D["DispatcherServlet<br/>@RestControllerAdvice ở đây"]
```

**3 ý phải nói:**

1. 401 qua entry point, 403 qua access denied handler.
2. Bắt `Exception` chung biến 403 thành 500.
3. Ưu tiên `oauth2ResourceServer`, không tự viết filter.

## 1. `@RestControllerAdvice` không bắt được lỗi JWT ném trong filter

Gọi API bằng token hết hạn, bạn nhận 401 với body rỗng dù advice đã viết sẵn JSON lỗi. `DelegatingFilterProxy` giao request cho `FilterChainProxy`, nó chọn `SecurityFilterChain` khớp URL, rồi filter đọc Bearer token từ chối luôn tại đó. `DispatcherServlet` đứng sau cả chuỗi, mà advice chỉ nghe được lỗi từ đó trở vào.

## 2. Trả JSON lỗi từ `AuthenticationEntryPoint`

```java
http.oauth2ResourceServer(o -> o.jwt(Customizer.withDefaults())
        .authenticationEntryPoint(entryPoint))                      // token hỏng, hết hạn
    .exceptionHandling(e -> e.authenticationEntryPoint(entryPoint)  // không gửi token
        .accessDeniedHandler(denied));                              // thiếu quyền
```

Phải khai entry point ở cả hai chỗ. Chỉ có `exceptionHandling` thì token hết hạn vẫn ra body rỗng, vì filter đọc token dùng entry point riêng của nó.

## 3. `@PreAuthorize` trả 500 thay vì 403 vì handler `Exception` chung

`@PreAuthorize` ném `AccessDeniedException` khi request đã vào trong `DispatcherServlet`, nên lần này advice bắt được, và `@ExceptionHandler(Exception.class)` sẽ trả 500. Thêm handler riêng cho `AccessDeniedException` rồi ném lại, chuỗi filter sẽ trả 403.

## 4. Lỗi hay gặp khi tự viết filter JWT

Gắn `@Component` lên filter là Spring Boot đăng ký nó thêm một lần ở servlet container, ngoài chuỗi bảo mật. Code tự viết cũng hay quên kiểm `exp`, `aud`, hoặc nuốt exception rồi cho request đi tiếp.

## Câu hỏi nối tiếp

- **Nhiều chain cho API và web?** Khai báo nhiều `SecurityFilterChain` với `securityMatcher` và `@Order`.
- **Xem filter nào đang chạy?** Bật log `org.springframework.security` mức DEBUG.
- **Bẫy:** Thêm `@ExceptionHandler(JwtException.class)` rồi yên tâm. Method đó không bao giờ chạy khi filter từ chối token, client vẫn nhận body rỗng.
