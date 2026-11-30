---
title: "Spring Security filter chain hoạt động thế nào, và vì sao @RestControllerAdvice không bắt được lỗi token?"
level: mid
access: pro
order: 410
subtopic: spring-security-oauth
tags: [spring-security, filter-chain, jwt]
posts: [spring-security-rest-jwt-resource-server, refresh-token-xoay-vong-va-phan-quyen-spring]
related: [authentication-vs-authorization-401-403, resource-server-jwt-validation-checklist, rbac-abac-permission-checks, servlet-filter-vs-handlerinterceptor]
---

## Trả lời ngắn

Servlet container gọi **`DelegatingFilterProxy` → `FilterChainProxy`**, chọn một **`SecurityFilterChain`** khớp request rồi chạy chuỗi filter (CORS, CSRF, xác thực bearer token, `ExceptionTranslationFilter`, `AuthorizationFilter`) **trước khi tới `DispatcherServlet`**. Lỗi token xảy ra trong filter, trước Spring MVC, nên **`@RestControllerAdvice` không thấy**; phải xử lý bằng **`AuthenticationEntryPoint`** và **`AccessDeniedHandler`**. Vì sao như vậy, xem câu [Servlet filter và HandlerInterceptor khác nhau thế nào](/interview/spring-boot/servlet-filter-vs-handlerinterceptor/).

## 1. Một chain cho API trông thế nào?

```java
@Bean
SecurityFilterChain api(HttpSecurity http) throws Exception {
    return http.securityMatcher("/api/**")
        .csrf(c -> c.disable())
        .sessionManagement(s -> s.sessionCreationPolicy(STATELESS))
        .authorizeHttpRequests(a -> a.requestMatchers("/api/public/**").permitAll()
                                     .anyRequest().authenticated())
        .oauth2ResourceServer(o -> o.jwt(Customizer.withDefaults())
                                    .authenticationEntryPoint(problemEntryPoint))   // 401
        .exceptionHandling(e -> e.accessDeniedHandler(problemDeniedHandler))        // 403
        .build();
}
```

## 2. Vì sao người thiếu quyền lại nhận 500?

`@PreAuthorize` ném `AccessDeniedException` **bên trong controller/service**, tức đã vào Spring MVC. Handler `@ExceptionHandler(Exception.class)` tóm luôn và trả 500, thay vì để exception bay lên `ExceptionTranslationFilter` thành 403. **Sửa**: bắt cụ thể, hoặc rethrow `AccessDeniedException`/`AuthenticationException`.

## 3. Review một `JwtAuthenticationFilter` tự viết?

Filter `extends OncePerRequestFilter`, có `@Component`, nạp user từ DB mỗi request, dùng `@Lazy` gỡ vòng phụ thuộc:

- **`@Component` đăng ký filter hai lần**: một trong servlet container (chạy cả cho `permitAll`), một trong security chain. Bỏ `@Component` hoặc `FilterRegistrationBean.setEnabled(false)`.
- **`@Lazy` che vấn đề thiết kế**: tách `JwtDecoder`/`PasswordEncoder` ra config riêng.
- **Query DB mỗi request** mất lợi ích của JWT: dựng `Authentication` từ claim hoặc cache.
- **Tốt nhất**: dùng `oauth2ResourceServer().jwt()` có sẵn: đã kiểm chữ ký, `exp`, `nbf`, xử lý lỗi chuẩn RFC 6750.

## Tóm tắt

- `DelegatingFilterProxy` → `FilterChainProxy` → `SecurityFilterChain` → filter.
- Lỗi trong filter không tới `@RestControllerAdvice`.
- 401 qua `AuthenticationEntryPoint`, 403 qua `AccessDeniedHandler`.
- Ưu tiên resource server có sẵn thay vì filter JWT tự viết.

## Câu hỏi nối tiếp

- **Nhiều `SecurityFilterChain`?** `securityMatcher` + `@Order`; chain đầu tiên khớp thắng.
- **Debug filter nào từ chối?** `logging.level.org.springframework.security=TRACE`.
- **`@Async` hay virtual thread mất user?** `SecurityContextHolder` dùng ThreadLocal; phải propagate context.
- **Bẫy:** "`permitAll()` nghĩa là filter xác thực không chạy." Vẫn chạy; token sai vẫn có thể bị 401.
