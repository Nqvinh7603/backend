---
title: "Spring Security cho REST API: filter chain stateless, đăng nhập và JWT với resource server"
description: "Thực hành Spring Boot 4 / Spring Security 7: filter chain cho API stateless, lưu mật khẩu bằng DelegatingPasswordEncoder, endpoint đăng nhập với AuthenticationManager, phát JWT bằng NimbusJwtEncoder, kiểm JWT bằng resource server, đổi claim roles thành ROLE_, trả 401/403 dạng JSON và CORS cho SPA."
date: 2026-11-18
area: security
level: senior
access: pro
kind: practice
series: backend-fundamentals
tags: [spring-security, jwt, oauth2-resource-server, filter-chain, bcrypt, cors]
---

> Cụm bài **Spring Security cho REST API**: **1. JWT với resource server** · [2. Refresh token và phân quyền](/posts/refresh-token-xoay-vong-va-phan-quyen-spring)

Lý thuyết JWT, session và bẫy của token đã có ở bài [xác thực: session cookie và JWT](/posts/xac-thuc-session-cookie-va-jwt); bài này là phần làm thật trên Spring Boot 4 và Spring Security 7. Đọc xong, bạn tự cấu hình được một API stateless: đăng nhập trả access token, mọi request sau mang `Authorization: Bearer`, lỗi 401/403 trả JSON đúng chuẩn. Mọi đoạn code lấy từ một lab đã chạy test (JDK 21, Boot 4.0.3).

:::summary
```mermaid
flowchart LR
  R["Request + Bearer"] --> B["BearerTokenAuthenticationFilter"]
  B --> E["ExceptionTranslationFilter<br/>401 / 403"]
  E --> A["AuthorizationFilter"]
  A --> D["Controller"]
```

- API stateless là một `SecurityFilterChain` riêng cho `/api/**`: `STATELESS`, tắt CSRF vì token đi trong **header**, không phải cookie.
- Không tự viết filter JWT: dùng `oauth2ResourceServer().jwt()`.
- `JwtDecoder` phải **cố định thuật toán**, kiểm `iss`, khoá HMAC **≥ 256 bit**.
- Claim `roles` cần `JwtAuthenticationConverter` (prefix `ROLE_`) để `hasRole` chạy.
- 401/403 sinh trong filter, **trước** `@RestControllerAdvice`: viết bằng `AuthenticationEntryPoint` và `AccessDeniedHandler`.

**Đọc tiếp nếu:** bạn sắp duyệt cấu hình Spring Security cho một REST API do AI viết.
:::

::::sheet
### Filter chain cho API stateless
Spring Security là dãy servlet filter chạy **trước** `DispatcherServlet`. API có chain riêng cho `/api/**`: không session, không CSRF, xác thực bằng **bearer token**.

```mermaid
flowchart TD
  R["Request"] --> B["BearerTokenAuthenticationFilter"]
  B --> E["ExceptionTranslationFilter"]
  E --> A["AuthorizationFilter"]
  A --> D["DispatcherServlet, controller"]
  B -.->|"token sai"| P1["401"]
  A -.->|"thiếu quyền"| P3["403"]
```

### Cấu hình chain
Không tự viết filter JWT: dùng **`oauth2ResourceServer().jwt()`**. Cuối chain là `denyAll()`: endpoint quên khai báo quyền trả 403 thay vì mở toang.

```java
http.securityMatcher("/api/**")
  .csrf(c -> c.disable())   // token trong header
  .sessionManagement(s -> s
    .sessionCreationPolicy(STATELESS))
  .oauth2ResourceServer(rs -> rs.jwt(...))
  .authorizeHttpRequests(a -> a
    .anyRequest().denyAll());
```

### Đăng nhập và ký token
Controller không tự so mật khẩu: **`AuthenticationManager`** kiểm qua `DaoAuthenticationProvider`, rồi `NimbusJwtEncoder` ký access token HS256.

- Mật khẩu: `DelegatingPasswordEncoder`, hash `{bcrypt}`
- Sai email hay sai mật khẩu: báo lỗi giống hệt
- JWT được ký, **không mã hoá**: đừng để dữ liệu nhạy cảm
- Nhiều service, SSO, MFA: dùng IdP với RS256 + JWKS

### JwtDecoder và claim roles
Decoder phải **cố định thuật toán**, kiểm `iss`, khoá HMAC ≥ 256 bit. Mặc định claim `scope` thành `SCOPE_xxx`; muốn `hasRole` thì đổi bằng `JwtAuthenticationConverter`.

| Claim trong token | Authority |
| --- | --- |
| `scope: "read"` (mặc định) | `SCOPE_read` |
| `roles: ["HR"]` + converter | `ROLE_HR` |

### 401, 403 và CORS
Lỗi xác thực sinh ra trong filter, nên **`@RestControllerAdvice` không thấy**. SPA ở origin khác cần CORS đúng origin; access token giữ trong bộ nhớ JS.

| Việc | Ai làm |
| --- | --- |
| 401 JSON | `AuthenticationEntryPoint` |
| 403 JSON | `AccessDeniedHandler` |
| Gửi cookie refresh | `allowCredentials(true)` |

### Ghi nhớ
- Tắt CSRF chỉ an toàn vì token đi trong header.
- Resource server kiểm token; authorization server phát token.
- Đừng nhét cả danh sách permission vào token.
- `FilterSecurityInterceptor` đã thay bằng `AuthorizationFilter`.
### Điểm phỏng vấn
- Vì sao advice không bắt lỗi token hết hạn? → Lỗi xảy ra trong filter, trước controller.
- JwtDecoder production phải kiểm gì? → Thuật toán cố định, chữ ký, `iss`, hạn.
- Khi nào HS256 tự phát là đủ? → API đơn lẻ; nhiều service thì dùng IdP.
### Lỗi thường gặp
- Tự viết `JwtAuthenticationFilter` thay vì dùng resource server.
- Nhét role vào claim `scope`, lẫn quyền uỷ cho client với vai trò.
- Lưu access token vào `localStorage`, XSS đọc được.
::::

## 1. Vấn đề

AI viết `OncePerRequestFilter` tự đọc JWT, "tin" `alg` trong header. Một token sửa thành `alg: none` gọi được `GET /api/v1/users`, lộ **toàn bộ danh sách nhân viên**. Test chỉ kiểm token hợp lệ nên vẫn xanh.

## 2. Ý chính

Filter chain là dãy bảo vệ ở cổng, controller là phòng bên trong. Người bị chặn ở cổng không bao giờ gặp lễ tân trong phòng, nên `@RestControllerAdvice` không thấy lỗi 401/403.

| Filter | Việc |
| --- | --- |
| **`BearerTokenAuthenticationFilter`** | lấy token từ header, gọi `JwtDecoder`, đặt `Authentication` vào `SecurityContext` |
| **`ExceptionTranslationFilter`** | chưa xác thực → 401, thiếu quyền → 403 |
| **`AuthorizationFilter`** | kiểm quy tắc `authorizeHttpRequests` (thay `FilterSecurityInterceptor` cũ) |

### 2.1 Ai phát token?

| Lựa chọn | Dùng khi | Không dùng khi |
| --- | --- | --- |
| Tự phát JWT HS256 + resource server | một API, một frontend của mình | nhiều service: ai giữ secret là ký được token |
| IdP ngoài (Keycloak, Auth0) + RS256/JWKS | nhiều service, SSO, MFA | một app nhỏ, không ai vận hành IdP |
| Spring Authorization Server | bạn là nhà cung cấp OAuth2 cho bên thứ ba | chỉ cần đăng nhập cho app của mình |

### 2.2 Decoder phải kiểm gì?

| Kiểm | Chống |
| --- | --- |
| **Cố định thuật toán** | đổi `alg` sang `none` hoặc RS256 → HS256 |
| **`iss`** (và `aud` khi nhiều API) | token của hệ khác |
| **Khoá ≥ 256 bit** | secret "123456" bị brute-force offline từ một token |

- JWT được **ký**, không được mã hoá: ai cũng đọc được payload. Không đặt PII vào claim.
- Tắt CSRF chỉ an toàn khi access token ở header. Đổi sang cookie thì bật lại CSRF.
- Đăng nhập: `AuthenticationManager` + `DaoAuthenticationProvider` kiểm mật khẩu (`DelegatingPasswordEncoder`, BCrypt chỉ đọc 72 byte đầu), rồi ký access token 15 phút.
- Access token giữ trong **bộ nhớ** JS, không `localStorage`; refresh token trong cookie `HttpOnly`.

## 3. Trong Java

```java
@Bean
SecurityFilterChain api(HttpSecurity http, ProblemJsonSecurityHandlers problems) throws Exception {
    http.securityMatcher("/api/**")
        .csrf(csrf -> csrf.disable())                  // token ở header, không ở cookie
        .cors(Customizer.withDefaults())               // preflight OPTIONS qua trước
        .sessionManagement(s -> s.sessionCreationPolicy(SessionCreationPolicy.STATELESS))
        .authorizeHttpRequests(a -> a
            .requestMatchers("/api/v1/auth/**").permitAll()
            .requestMatchers("/api/v1/users/**").hasRole("HR")
            .anyRequest().denyAll())                   // quên khai báo quyền -> 403
        .oauth2ResourceServer(o -> o
            .jwt(j -> j.jwtAuthenticationConverter(rolesConverter())) // "roles":["HR"] -> ROLE_HR
            .authenticationEntryPoint(problems).accessDeniedHandler(problems))
        .exceptionHandling(e -> e.authenticationEntryPoint(problems).accessDeniedHandler(problems));
    return http.build();
}
// không token -> 401 + WWW-Authenticate: Bearer; token sửa 2 ký tự -> 401
```

Decoder: `NimbusJwtDecoder.withSecretKey(key).macAlgorithm(MacAlgorithm.HS256).build()`, thêm validator cho `iss`. Ngôn ngữ khác: Node.js dùng `jose` với `algorithms: ["HS256"]`; Go dùng `golang-jwt` với `WithValidMethods`.

::::deep[Spring Security 7: authority `FACTOR_*`]
Từ Security 7 (Boot 4), mỗi cách xác thực thêm một authority "yếu tố": đăng nhập mật khẩu có `FACTOR_PASSWORD`, bearer token có `FACTOR_BEARER`. Đây là nền cho MFA.

Khi ký token, đừng ném nguyên `getAuthorities()` vào claim `roles`: token sẽ lẫn `FACTOR_PASSWORD`. Chỉ lấy authority bắt đầu bằng `ROLE_`. Danh tính lấy bằng `authentication.getName()`; không có `getEmail()`.
::::

## 4. Làm việc với AI

**Giao cho AI:** test tích hợp cho token hết hạn (inject `Clock`), `alg: none`, issuer khác, sai mật khẩu.

**Tự kiểm trong code AI viết:**

- [ ] Không có `OncePerRequestFilter` tự đọc JWT.
- [ ] Decoder cố định thuật toán và kiểm `iss`; secret đọc từ môi trường, ≥ 32 byte.
- [ ] Claim chỉ có `sub`, `roles`, thời hạn; không mật khẩu, không PII.
- [ ] Có `anyRequest().denyAll()` hoặc `authenticated()` ở cuối.
- [ ] 401/403 trả ProblemDetail qua entry point và access denied handler, cả trong `oauth2ResourceServer`.

## 5. Bài tập

### Bài 1: Role không ăn

Token có `"roles": ["HR"]`, endpoint `hasRole("HR")`, nhưng mọi request trả 403. AI đề xuất đổi claim thành `"scope": "HR"` rồi dùng `hasAuthority("SCOPE_HR")`. Bạn sửa thế nào?

::::deep[Lời giải Bài 1]
Mặc định resource server chỉ đọc claim `scope`/`scp` và thêm prefix `SCOPE_`, nên `roles` bị bỏ qua. Đề xuất của AI chạy được nhưng lẫn khái niệm: **scope** là quyền người dùng uỷ cho một client, **role** là việc người dùng được làm. Lên IdP thật, `SCOPE_HR` lẫn với scope thật.

Sửa: `JwtGrantedAuthoritiesConverter` với `setAuthoritiesClaimName("roles")` và `setAuthorityPrefix("ROLE_")`, gắn qua `JwtAuthenticationConverter`.
::::

### Bài 2: 401 không trả JSON

Team viết `@RestControllerAdvice` bắt `AuthenticationException` để trả JSON. Gọi API không token vẫn nhận body mặc định, không phải ProblemDetail. Vì sao, sửa thế nào?

::::deep[Lời giải Bài 2]
Lỗi xác thực sinh trong filter, trước `DispatcherServlet`, nên controller advice không bao giờ thấy. Viết `AuthenticationEntryPoint` (401, header `WWW-Authenticate: Bearer`) và `AccessDeniedHandler` (403) trả `application/problem+json`. Gắn vào cả `oauth2ResourceServer(...)` (token sai) lẫn `exceptionHandling(...)` (không có token). Body không nêu lý do chi tiết (hết hạn, sai chữ ký); log ở server là đủ.
::::

## Tóm tắt

- Chain riêng cho `/api/**`: stateless, tắt CSRF chỉ vì token ở header.
- Dùng `oauth2ResourceServer().jwt()`, không tự viết filter.
- Decoder: thuật toán cố định, kiểm `iss`, khoá ≥ 256 bit.
- Claim `roles` cần `JwtAuthenticationConverter`.
- 401/403 viết ở entry point và access denied handler, không ở controller advice.

Đọc thêm: [Xác thực: session, cookie và JWT](/posts/xac-thuc-session-cookie-va-jwt).

## Từ vựng tiếng Anh

| Term | Phát âm | Nghĩa | Ví dụ câu tiếng Anh dùng trong phỏng vấn |
| --- | --- | --- | --- |
| filter chain | /ˈfɪl.tɚ tʃeɪn/ | dãy filter bảo mật | "Every API request goes through the security filter chain before it reaches a controller." |
| resource server | /ˈriː.sɔːrs ˈsɝː.vɚ/ | service chỉ kiểm token | "Our API is a resource server: it validates tokens but never issues them." |
| stateless | /ˈsteɪt.ləs/ | không giữ phiên | "The chain is stateless, so any instance can serve any request." |
| bearer token | /ˈber.ɚ ˈtoʊ.kən/ | token "ai cầm là dùng được" | "A bearer token works for whoever holds it, so keep it short-lived." |
| entry point | /ˈen.tri pɔɪnt/ | nơi trả lời 401 | "The authentication entry point returns a problem JSON with a Bearer challenge." |
| signing key | /ˈsaɪ.nɪŋ kiː/ | khoá ký | "With HS256 the verifying key is also a signing key." |
| algorithm pinning | /ˈæl.ɡə.rɪ.ðəm ˈpɪn.ɪŋ/ | cố định thuật toán | "Pinning the algorithm blocks the alg-none trick." |
| authority | /əˈθɔːr.ə.ti/ | quyền (chuỗi) trong Spring | "A role is just an authority with the ROLE_ prefix." |
| preflight request | /ˈpriː.flaɪt rɪˈkwest/ | request OPTIONS của CORS | "The preflight must pass before the browser sends the real call." |
| deny by default | /dɪˈnaɪ baɪ dɪˈfɔːlt/ | cấm mặc định | "We end the rules with denyAll, so a forgotten endpoint is closed, not open." |
