---
title: "Spring Security filter chain hoạt động thế nào, và vì sao @RestControllerAdvice không bắt được lỗi token?"
level: mid
access: pro
order: 410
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

Request đi qua **chuỗi filter bảo mật trước khi tới `DispatcherServlet`**. Lỗi token xảy ra trong filter nên **`@RestControllerAdvice` không thấy**; trả lỗi bằng **`AuthenticationEntryPoint`** và **`AccessDeniedHandler`**.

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

## 1. Request đi qua những gì?

Giống vào sân bay: qua cổng an ninh (filter) trước, rồi mới tới cửa lên máy bay (controller). Bị giữ ở an ninh thì cửa lên máy bay không bao giờ biết.

- `DelegatingFilterProxy` → `FilterChainProxy` → `SecurityFilterChain` khớp URL.
- Hết chuỗi filter mới tới `DispatcherServlet` và controller.

```java
http.oauth2ResourceServer(o -> o.jwt(Customizer.withDefaults()))
    .exceptionHandling(e -> e.authenticationEntryPoint(entryPoint).accessDeniedHandler(denied));
```

## 2. Vì sao người thiếu quyền lại nhận 500?

`@PreAuthorize` ném `AccessDeniedException` bên trong controller; `@ExceptionHandler(Exception.class)` bắt chung và trả 500. Bắt exception cụ thể, hoặc ném lại `AccessDeniedException`.

## 3. Filter JWT tự viết hay sai chỗ nào?

- Gắn `@Component` thì filter bị đăng ký hai lần: một lần trong chuỗi bảo mật, một lần ở servlet.
- Quên kiểm `exp`, `aud` hoặc nuốt exception rồi cho qua.

## Câu hỏi nối tiếp

- **Nhiều chain cho API và web?** Khai báo nhiều `SecurityFilterChain` với `securityMatcher` và `@Order`.
- **Xem filter nào đang chạy?** Bật log `org.springframework.security` mức DEBUG.
- **Bẫy:** "`@RestControllerAdvice` bắt được lỗi JWT." Lỗi xảy ra trong filter, trước Spring MVC.
