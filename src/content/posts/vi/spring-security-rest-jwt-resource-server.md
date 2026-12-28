---
title: "Spring Security cho REST API: filter chain stateless, đăng nhập và JWT với resource server"
description: "Một filter JWT tự viết tin luôn token ghi alg none, và danh sách nhân viên lộ ra ngoài. Làm lại bằng resource server của Spring Security 7: dựng filter chain, ký token lúc đăng nhập, và trả lỗi 401, 403 dạng JSON."
date: 2026-11-18
area: security
level: senior
access: pro
kind: practice
series: backend-fundamentals
tags: [spring-security, jwt, oauth2-resource-server, filter-chain, bcrypt, cors]
---

> Cụm bài **Spring Security cho REST API**: **1. JWT với resource server** · [2. Refresh token và phân quyền](/posts/refresh-token-xoay-vong-va-phan-quyen-spring)

:::summary
Với API dùng bearer token, để `oauth2ResourceServer().jwt()` của Spring Security kiểm token, đừng tự viết filter. `JwtDecoder` phải cố định thuật toán và kiểm `iss`, còn claim `roles` cần một converter thì `hasRole` mới chạy. Lỗi 401 và 403 sinh ra trước khi tới controller, nên JSON của chúng viết ở `AuthenticationEntryPoint` và `AccessDeniedHandler`.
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

Bạn nhờ AI thêm JWT cho API nhân sự. Nó đưa một class kế thừa `OncePerRequestFilter`, tự tách token khỏi header, đọc xem token khai thuật toán gì rồi kiểm theo thuật toán đó. Test gửi token hợp lệ vào, xanh. Sau này có người sửa token thành `alg: none`, bỏ chữ ký đi, gọi `GET /api/v1/users` và nhận về toàn bộ danh sách nhân viên.

Phần này Spring Security đã làm sẵn. Dưới đây dựng lại một API không giữ phiên, code lấy từ một lab đã chạy test (JDK 21, Spring Boot 4.0.3). Nếu còn phân vân nên dùng session hay JWT thì xem [bài xác thực](https://steelreed.com/posts/xac-thuc-session-cookie-va-jwt/) trước.

## Request đi qua ba cửa rồi mới tới controller

```mermaid
flowchart LR
  R["Request + Bearer"] --> B["BearerTokenAuthenticationFilter"]
  B --> E["ExceptionTranslationFilter<br/>401 / 403"]
  E --> A["AuthorizationFilter"]
  A --> D["Controller"]
```

Spring Security là một dãy filter đứng trước `DispatcherServlet`. `BearerTokenAuthenticationFilter` lấy token trong header và nhờ `JwtDecoder` kiểm. Token ổn thì tới `AuthorizationFilter` xem đường dẫn này cần quyền gì. Filter ở giữa đổi lỗi chưa đăng nhập thành 401, thiếu quyền thành 403. Request hỏng bị trả về ngay ở đây, controller không hề biết có nó.

Cấu hình cho cả dãy đó nằm trong một bean:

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

Đọc từ dưới lên thì `denyAll()` đáng để ý nhất. Tháng sau có người thêm endpoint mà quên khai quyền, họ sẽ nhận 403 ngay lúc thử, thay vì endpoint lặng lẽ mở cho cả thế giới. Còn `csrf.disable()` chỉ đúng khi token đi trong header. Ngày nào chuyển access token sang cookie thì bật nó lại.

## Decoder không nghe theo token

Token gửi vào là do người ngoài đưa, kể cả dòng `alg` trong header của nó. Vì vậy thuật toán chọn sẵn ở phía mình, `NimbusJwtDecoder.withSecretKey(key).macAlgorithm(MacAlgorithm.HS256).build()`, và token `alg: none` ở đầu bài sẽ bị từ chối. Gắn thêm validator cho `iss`. Khi nhiều API cùng nhận token từ một nơi phát thì kiểm luôn `aud`.

Khoá phải dài từ 256 bit và đọc từ biến môi trường. Ai có một token trong tay là thử đoán khoá được trên máy của họ, bao nhiêu lần tuỳ thích, server không thấy gì. Khoá kiểu `123456` coi như không có.

## Ký token lúc đăng nhập

Endpoint đăng nhập đưa email và mật khẩu cho `AuthenticationManager`, không tự so. Đúng thì dùng `NimbusJwtEncoder` ký một access token 15 phút. Sai email hay sai mật khẩu đều trả cùng một câu, để người ngoài không dò được email nào có tài khoản.

Trong token chỉ cần `sub`, `roles` và thời hạn. JWT được ký chứ không được mã hoá, ai cầm cũng đọc được.

Từ Security 7 có một chỗ dễ vấp. Đăng nhập bằng mật khẩu xong, danh sách quyền có thêm `FACTOR_PASSWORD`, dùng cho xác thực nhiều lớp. Đổ nguyên `getAuthorities()` vào claim `roles` là token mang theo cả nó, nên lọc lấy những cái bắt đầu bằng `ROLE_`.

HS256 dùng một khoá cho cả ký lẫn kiểm. Một API, một frontend của mình thì gọn và đủ. Khi có service thứ hai cần kiểm token, đưa khoá cho nó cũng là cho nó quyền phát token. Tới lúc đó mình chuyển việc đăng nhập sang một chỗ riêng như Keycloak, ký bằng RS256, các service chỉ lấy khoá công khai về kiểm.

## Gọi thử từ SPA

SPA chạy ở origin khác thì trình duyệt gửi trước một request `OPTIONS` để hỏi phép. Request này không mang token, nên phải có `.cors(...)` trong chain để nó được trả lời trước khi tới bước kiểm quyền. Khai đúng origin của frontend. Đừng để `*`, vì cookie sẽ không đi kèm được.

Phía frontend giữ access token trong một biến JavaScript, tải lại trang thì xin cái mới bằng [refresh token trong cookie `HttpOnly`](https://steelreed.com/posts/refresh-token-xoay-vong-va-phan-quyen-spring/). Cất vào `localStorage` tiện hơn, nhưng một lỗi XSS là mất.

Chạy lần đầu, nhiều người gặp hai chuyện: role có trong token mà vẫn 403, và 401 trả về không đúng dạng JSON mình viết. Hai bài dưới đây là hai chuyện đó.

## Bài tập

### Bài 1: Role không ăn

Token có `"roles": ["HR"]`, endpoint khai `hasRole("HR")`, vậy mà request nào cũng 403. AI đề xuất đổi claim thành `"scope": "HR"` rồi dùng `hasAuthority("SCOPE_HR")`. Bạn sửa thế nào?

::::deep[Lời giải Bài 1]
Mặc định resource server chỉ đọc claim `scope` hoặc `scp` và thêm `SCOPE_` ở trước. Claim `roles` bị bỏ qua, người dùng coi như không có quyền gì.

Đề xuất của AI chạy được nhưng lẫn hai khái niệm. Scope là phần quyền người dùng giao cho một ứng dụng, role là việc chính người đó được làm. Sau này chuyển sang một IdP thật, `SCOPE_HR` sẽ nằm lẫn với scope thật và không ai nhớ vì sao.

Sửa bằng `JwtGrantedAuthoritiesConverter` với `setAuthoritiesClaimName("roles")` và `setAuthorityPrefix("ROLE_")`, gắn vào chain qua `JwtAuthenticationConverter`. Trong code ở trên, đó là `rolesConverter()`.
::::

### Bài 2: 401 không trả JSON

Team viết `@RestControllerAdvice` bắt `AuthenticationException` để trả ProblemDetail. Gọi API không kèm token thì vẫn nhận body mặc định. Vì sao, và sửa ở đâu?

::::deep[Lời giải Bài 2]
Lỗi xảy ra trong filter, trước `DispatcherServlet`, nên advice của controller không bao giờ thấy nó.

Viết một `AuthenticationEntryPoint` trả 401 kèm header `WWW-Authenticate: Bearer`, và một `AccessDeniedHandler` trả 403, cả hai với `application/problem+json`. Gắn chúng ở hai nơi: trong `oauth2ResourceServer(...)` cho token sai, và trong `exceptionHandling(...)` cho request không có token. Quên một nơi thì một nửa số lỗi vẫn ra body cũ.

Đừng ghi lý do chi tiết như hết hạn hay sai chữ ký vào body. Ghi vào log ở server là đủ.
::::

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
