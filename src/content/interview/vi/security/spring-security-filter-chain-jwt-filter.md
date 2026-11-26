---
title: "Spring Security filter chain hoạt động thế nào, và vì sao @RestControllerAdvice không bắt được lỗi token?"
level: mid
access: pro
order: 120
tags: [spring-security, filter-chain, jwt]
posts: [spring-security-rest-jwt-resource-server, refresh-token-xoay-vong-va-phan-quyen-spring]
related: [authentication-vs-authorization-401-403, resource-server-jwt-validation-checklist, rbac-abac-permission-checks]
---

## Trả lời ngắn

Servlet container gọi `DelegatingFilterProxy` → `FilterChainProxy`, chọn một `SecurityFilterChain` khớp request rồi chạy chuỗi filter (CORS, CSRF, xác thực bearer token, `ExceptionTranslationFilter`, `AuthorizationFilter`) trước khi tới `DispatcherServlet`. Vì lỗi token xảy ra trong filter, trước Spring MVC, nên `@RestControllerAdvice` không thấy; phải xử lý bằng `AuthenticationEntryPoint` và `AccessDeniedHandler`.

## Giải thích sâu

```java
@Bean
SecurityFilterChain api(HttpSecurity http) throws Exception {
    return http.securityMatcher("/api/**")
        .csrf(c -> c.disable())
        .sessionManagement(s -> s.sessionCreationPolicy(STATELESS))
        .authorizeHttpRequests(a -> a.requestMatchers("/api/public/**").permitAll()
                                     .anyRequest().authenticated())
        .oauth2ResourceServer(o -> o.jwt(Customizer.withDefaults())
                                    .authenticationEntryPoint(problemEntryPoint))
        .exceptionHandling(e -> e.accessDeniedHandler(problemDeniedHandler))
        .build();
}
```

### `@ExceptionHandler(Exception.class)` làm người thiếu quyền nhận 500

`@PreAuthorize` ném `AccessDeniedException` bên trong controller/service — tức đã vào Spring MVC. Handler bắt `Exception` tóm luôn nó và trả 500 thay vì để exception bay lên `ExceptionTranslationFilter` thành 403. Sửa: bắt cụ thể, hoặc rethrow `AccessDeniedException`/`AuthenticationException`.

### Review một `JwtAuthenticationFilter` tự viết

Filter `extends OncePerRequestFilter`, có `@Component`, nạp user từ DB mỗi request, dùng `@Lazy` gỡ vòng phụ thuộc:

- `@Component` khiến Spring Boot đăng ký filter **hai lần**: một trong servlet container (chạy cho mọi request, kể cả `permitAll`) và một trong security chain. Bỏ `@Component` hoặc tắt bằng `FilterRegistrationBean.setEnabled(false)`.
- `@Lazy` che giấu vấn đề thiết kế; tách bean `JwtDecoder`/`PasswordEncoder` ra config riêng.
- Query DB mỗi request mất lợi ích của JWT; dựng `Authentication` từ claim hoặc cache.
- Tốt nhất: dùng `oauth2ResourceServer().jwt()` có sẵn, đã kiểm chữ ký, `exp`, `nbf`, xử lý lỗi chuẩn RFC 6750.

## Mẹo trả lời / Câu hỏi nối tiếp

- Nối tiếp: "Nhiều `SecurityFilterChain` thì sao?" → dùng `securityMatcher` + `@Order`; chain đầu tiên khớp sẽ thắng.
- Ý ghi điểm: bật `logging.level.org.springframework.security=TRACE` để xem filter nào chạy và vì sao từ chối.
- Nhắc `SecurityContextHolder` dùng ThreadLocal — chạy `@Async` hoặc virtual thread cần propagate context.
- **Hiểu lầm thường gặp:** "`permitAll()` nghĩa là filter xác thực không chạy" — vẫn chạy; token sai vẫn có thể bị 401.
