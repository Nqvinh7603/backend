---
title: "Spring Security cho REST API: filter chain stateless, đăng nhập và JWT với resource server"
description: "Thực hành Spring Boot 4 / Spring Security 7: filter chain cho API stateless, lưu mật khẩu bằng DelegatingPasswordEncoder, endpoint đăng nhập với AuthenticationManager, phát JWT bằng NimbusJwtEncoder, kiểm JWT bằng resource server, đổi claim roles thành ROLE_, trả 401/403 dạng JSON và CORS cho SPA."
date: 2026-11-18
area: security
level: senior
kind: practice
series: backend-fundamentals
tags: [spring-security, jwt, oauth2-resource-server, filter-chain, bcrypt, cors]
---

> Cụm bài **Spring Security cho REST API**: **1. JWT với resource server** · [2. Refresh token và phân quyền](/posts/refresh-token-xoay-vong-va-phan-quyen-spring)

Lý thuyết JWT, session và bẫy của token đã có ở bài [xác thực: session cookie và JWT](/posts/xac-thuc-session-cookie-va-jwt); bài này là phần làm thật trên Spring Boot 4 và Spring Security 7. Đọc xong, bạn tự cấu hình được một API stateless: đăng nhập trả access token, mọi request sau mang `Authorization: Bearer`, lỗi 401/403 trả JSON đúng chuẩn. Mọi đoạn code lấy từ một lab đã chạy test (JDK 21, Boot 4.0.3).

:::summary
- API stateless = một `SecurityFilterChain` với `securityMatcher("/api/**")`, `STATELESS`, tắt CSRF (chỉ an toàn vì token đi trong header, không phải cookie).
- Không tự viết filter JWT: dùng `oauth2ResourceServer().jwt()`, Spring đã có `BearerTokenAuthenticationFilter`.
- Đăng nhập: `AuthenticationManager` + `DaoAuthenticationProvider` kiểm mật khẩu, rồi `NimbusJwtEncoder` ký token HS256.
- `JwtDecoder` phải **cố định thuật toán**, kiểm `iss`, khoá HMAC ≥ 256 bit.
- Mặc định claim `scope` thành `SCOPE_xxx`; muốn `hasRole` thì đổi bằng `JwtAuthenticationConverter` (claim `roles` → `ROLE_xxx`).
- Bẫy số 1: lỗi xác thực xảy ra trong filter, **trước** `@RestControllerAdvice`, nên 401/403 JSON phải viết bằng `AuthenticationEntryPoint` và `AccessDeniedHandler`.

**Hình dung:** filter chain là dãy bảo vệ ở cổng toà nhà; controller là phòng làm việc bên trong. Người bị chặn ở cổng không bao giờ gặp lễ tân trong phòng (controller advice).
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

## 1. Filter chain cho API stateless

**Ý chính:** API có chain riêng cho `/api/**`: không session, không CSRF, xác thực bằng bearer token.

```mermaid
flowchart LR
  R[Request] --> C[CorsFilter]
  C --> B[BearerTokenAuthenticationFilter]
  B --> E[ExceptionTranslationFilter]
  E --> A[AuthorizationFilter]
  A --> D[DispatcherServlet và controller]
  B -.token sai.-> P401[401 qua AuthenticationEntryPoint]
  A -.thiếu quyền.-> P403[403 qua AccessDeniedHandler]
```

| Filter | Việc |
| --- | --- |
| **`BearerTokenAuthenticationFilter`** | Lấy token từ header, gọi `JwtDecoder`, đặt `Authentication` vào `SecurityContext` |
| **`ExceptionTranslationFilter`** | Bắt exception của filter sau: chưa xác thực → 401, thiếu quyền → 403 |
| **`AuthorizationFilter`** | Kiểm quy tắc `authorizeHttpRequests` bằng `AuthorizationManager` |

:::pitfall[FilterSecurityInterceptor đã là chuyện cũ]{level=mid}
Từ Spring Security 6, bước kiểm quyền là **`AuthorizationFilter`**; tìm đúng tên mới khi đọc log debug.
:::

Cấu hình thật của lab (rút phần CORS và bean xuống dưới):

```java
@Bean
SecurityFilterChain api(HttpSecurity http, PermissionAuthorizationManager permissionCheck,
                        ProblemJsonSecurityHandlers problems) throws Exception {
    http.securityMatcher("/api/**")
        .csrf(csrf -> csrf.disable())                 // access token đi trong header, không phải cookie
        .cors(Customizer.withDefaults())
        .sessionManagement(s -> s.sessionCreationPolicy(SessionCreationPolicy.STATELESS))
        .authorizeHttpRequests(auth -> auth
            .requestMatchers(HttpMethod.POST, "/api/v1/auth/login", "/api/v1/auth/refresh").permitAll()
            .requestMatchers(HttpMethod.POST, "/api/v1/auth/logout").authenticated()
            .requestMatchers("/api/v1/**").access(permissionCheck)   // phần 2
            .anyRequest().denyAll())                                  // deny-by-default
        .oauth2ResourceServer(rs -> rs
            .jwt(jwt -> jwt.jwtAuthenticationConverter(jwtAuthenticationConverter()))
            .authenticationEntryPoint(problems)
            .accessDeniedHandler(problems))
        .exceptionHandling(e -> e.authenticationEntryPoint(problems).accessDeniedHandler(problems));
    return http.build();
}
```

:::tradeoff[Tắt CSRF: an toàn khi nào]{level=senior}
An toàn vì trình duyệt không tự gửi header `Authorization`. Đổi access token sang cookie thì phải bật lại CSRF hoặc kiểm `Origin`.
:::

::::deep[FilterSecurityInterceptor, CSRF và deny-by-default]
- Nhiều hướng dẫn cũ tả bước kiểm quyền bằng `FilterSecurityInterceptor`; nó chỉ còn cho cấu hình cũ `authorizeRequests` (đã deprecated). Cũng tìm đúng tên khi viết quy tắc tuỳ biến.
- CSRF lợi dụng việc trình duyệt **tự gửi cookie**. Endpoint `/auth/refresh` nhận refresh token qua cookie; ở đó phòng thủ là `SameSite=Strict`, `Path` hẹp và CORS chỉ cho origin của SPA (phần 2).
- `anyRequest().denyAll()` ở cuối là quy tắc "cấm mặc định": endpoint mới quên khai báo quyền trả 403 thay vì mở toang.
::::

## 2. Resource server, authorization server hay IdP ngoài

**Ý chính:** resource server chỉ **kiểm** token, authorization server **phát** token; API đơn lẻ tự phát HS256 là đủ, nhiều service thì dùng IdP với RS256 + JWKS.

| Lựa chọn | Hợp khi | Cái giá |
| --- | --- | --- |
| Tự phát JWT HS256 + resource server | Một API, một frontend của chính mình | Tự lo login, refresh, khoá; mọi service kiểm token đều cầm **cùng** secret |
| Spring Authorization Server | Bạn phải là nhà cung cấp OAuth2 cho bên thứ ba | Nhiều code, nhiều luồng, khó vận hành |
| IdP ngoài (Keycloak...) | Nhiều service, SSO, MFA, social login | Thêm một hệ thống; API chỉ cần `issuer-uri` |

:::pitfall[JWT được ký, không được mã hoá]{level=junior}
Header và payload chỉ là Base64url, ai cũng đọc được; chữ ký chống **sửa**, không chống **đọc**. Không đặt mật khẩu, số thẻ, dữ liệu cá nhân vào claim.
:::

::::deep[HS256 hay khoá bất đối xứng, và vì sao không tự viết filter]
- IdP ví dụ: Keycloak, Auth0, Cognito. Với HS256, ai giữ secret là **ký được** token. Từ hai service trở lên: RS256/ES256, IdP giữ private key, service chỉ tải public key qua JWKS. Cấu hình JWKS và kiểm `aud` ở [mục 7 bài xác thực](/posts/xac-thuc-session-cookie-va-jwt).
- Hay gặp câu JWT "được mã hoá bằng HS256/RS256", decode bị gọi là "giải mã". Sai: JWS được **ký**.
- Đừng tự viết `OncePerRequestFilter` đọc JWT: starter `spring-boot-starter-security-oauth2-resource-server` cho sẵn việc tách header, kiểm chữ ký, `exp`/`nbf`, và 401 kèm `WWW-Authenticate` đúng RFC 6750.
::::

## 3. Lưu mật khẩu và nạp user

**Ý chính:** `DelegatingPasswordEncoder` (tiền tố `{bcrypt}`) cho đổi thuật toán sau này mà không vỡ hash cũ; sai email hay sai mật khẩu báo lỗi giống hệt.

```java
@Bean
PasswordEncoder passwordEncoder() {
    // {bcrypt}$2a$10$... : tiền tố cho phép chuyển sang argon2 sau này
    return PasswordEncoderFactories.createDelegatingPasswordEncoder();
}
```

```java
@Override
@Transactional(readOnly = true)
public UserDetails loadUserByUsername(String email) {
    var u = users.findByEmailIgnoreCase(email)            // @EntityGraph nạp luôn roles
            .orElseThrow(() -> new UsernameNotFoundException("Bad credentials"));
    return User.withUsername(u.getEmail())
            .password(u.getPassword())
            .roles(u.getRoles().stream().map(r -> r.getName()).toArray(String[]::new)) // -> ROLE_xxx
            .build();
}
```

BCrypt chỉ đọc **72 byte** đầu, nên DTO giới hạn `@Size(max = 72)`.

::::deep[BCrypt và ẩn email tồn tại]
- Giới hạn 72 để người dùng không tưởng phần sau có tác dụng. Chọn BCrypt/Argon2, cost bao nhiêu: [lưu mật khẩu và mã hoá dữ liệu cá nhân](/posts/luu-mat-khau-va-ma-hoa-du-lieu-ca-nhan).
- `UserDetailsService` nạp user theo email. `DaoAuthenticationProvider` mặc định ẩn `UsernameNotFoundException` thành `BadCredentialsException`, nên không dò được email nào tồn tại. Thông điệp exception vẫn nên trung tính, phòng khi bị log ra.
::::

## 4. Endpoint đăng nhập: AuthenticationManager rồi ký JWT

**Ý chính:** controller không tự so mật khẩu: đưa cho `AuthenticationManager`, nhận `Authentication` đã xác thực, rồi `JwtService` ký access token.

```mermaid
sequenceDiagram
  participant SPA
  participant API as AuthController
  participant AM as AuthenticationManager
  participant DB
  SPA->>API: POST /api/v1/auth/login {email, password}
  API->>AM: authenticate(unauthenticated token)
  AM->>DB: loadUserByUsername(email)
  AM-->>API: Authentication (ROLE_ADMIN, FACTOR_PASSWORD)
  API-->>SPA: 200 {accessToken} + Set-Cookie refresh_token
```

```java
@PostMapping("/login")
public ResponseEntity<ApiResponse<TokenResponse>> login(@Valid @RequestBody LoginRequest req) {
    Authentication auth = authManager.authenticate(
            UsernamePasswordAuthenticationToken.unauthenticated(req.email(), req.password()));
    var user = users.findByEmailIgnoreCase(auth.getName()).orElseThrow();
    // Spring Security 7 thêm FACTOR_PASSWORD; chỉ đưa ROLE_ vào token.
    var roles = auth.getAuthorities().stream().map(a -> a.getAuthority())
            .filter(a -> a.startsWith("ROLE_")).map(a -> a.substring(5)).toList();
    return withTokens(jwtService.issueAccessToken(user.getEmail(), roles), refreshTokens.issue(user));
}
```

Boot không tự expose `AuthenticationManager` cho controller, nên khai báo tường minh:

```java
@Bean
AuthenticationManager authenticationManager(UserDetailsService uds, PasswordEncoder encoder) {
    DaoAuthenticationProvider provider = new DaoAuthenticationProvider(uds);
    provider.setPasswordEncoder(encoder);
    return new ProviderManager(provider);
}
```

:::til[Spring Security 7 gắn thêm authority FACTOR_*]{level=senior}
Đăng nhập mật khẩu có `FACTOR_PASSWORD`, bearer token có `FACTOR_BEARER`. Ném nguyên `getAuthorities()` vào claim `roles` là token lẫn `FACTOR_PASSWORD`; chỉ lấy `ROLE_`.
:::

:::pitfall[authentication.getEmail() không tồn tại]{level=junior}
Danh tính là **`getName()`** (ở đây là email). Prompt bảo AI dùng `authentication.getEmail()` cho code không compile.
:::

::::deep[Lỗi đăng nhập, FACTOR_* và getEmail]
- Sai mật khẩu ném `BadCredentialsException`; một `@ExceptionHandler` trong controller đổi thành 401 ProblemDetail "Invalid email or password". Chạy được vì lỗi xảy ra **trong** controller, không phải trong filter.
- Từ Security 7 (Boot 4), mỗi cách xác thực thêm một authority "yếu tố", là nền cho MFA: quy tắc có thể đòi đủ hai yếu tố. Token lẫn `FACTOR_PASSWORD` làm mọi quyền dựa trên danh sách đó sai lệch.
- `getName()` là email vì `UserDetails` dùng email làm username. Tệ hơn compile lỗi: AI "chữa" bằng cách ép kiểu principal tuỳ tiện.
::::

## 5. Ký và kiểm token

**Ý chính:** encoder và decoder dùng chung một `SecretKey` ≥ 256 bit từ biến môi trường; decoder cố định HS256, kiểm `iss`, không tin `alg` trong header.

```java
public String issueAccessToken(String email, Collection<String> roles) {
    Instant now = Instant.now();
    JwtClaimsSet claims = JwtClaimsSet.builder()
            .issuer(props.issuer()).subject(email)
            .issuedAt(now).expiresAt(now.plus(props.accessTtl()))   // 15 phút
            .claim("roles", List.copyOf(roles))                      // không mật khẩu, không PII
            .build();
    JwsHeader header = JwsHeader.with(MacAlgorithm.HS256).build();
    return encoder.encode(JwtEncoderParameters.from(header, claims)).getTokenValue();
}
```

::::deep[Bean SecretKey, JwtEncoder, JwtDecoder và cấu hình]
```java
@Bean
SecretKey jwtKey(JwtProperties props) {
    byte[] bytes = Base64.getDecoder().decode(props.secret());
    if (bytes.length < 32) throw new IllegalStateException("HS256 key must be at least 256 bits");
    return new SecretKeySpec(bytes, "HmacSHA256");
}

@Bean
JwtEncoder jwtEncoder(SecretKey jwtKey) {
    return new NimbusJwtEncoder(new ImmutableSecret<>(jwtKey));
}

@Bean
JwtDecoder jwtDecoder(SecretKey jwtKey, JwtProperties props) {
    NimbusJwtDecoder decoder = NimbusJwtDecoder.withSecretKey(jwtKey)
            .macAlgorithm(MacAlgorithm.HS256)          // cố định thuật toán
            .build();
    decoder.setJwtValidator(JwtValidators.createDefaultWithIssuer(props.issuer())); // exp, nbf, iss
    return decoder;
}
```

```properties
# Chỉ để dev; môi trường dùng chung đọc từ biến môi trường / secret manager
app.jwt.secret=${JWT_SECRET:ZGV2LW9ubHktc2VjcmV0LWRldi1vbmx5LXNlY3JldC0zMmJ5dGVzISE=}
app.jwt.issuer=https://hr.example.dev
app.jwt.access-ttl=15m
app.jwt.refresh-ttl=7d
```

`JwtProperties` là `record` có `@ConfigurationProperties(prefix = "app.jwt")`, kiểu `Duration` cho TTL, và ném lỗi lúc khởi động nếu thiếu secret: app không lên còn hơn lên với secret rỗng.
::::

| Decoder phải | Chống gì |
| --- | --- |
| **Cố định thuật toán** | Đổi `alg` (RS256 → HS256 dùng public key làm secret, hoặc `alg: none`) |
| **Kiểm `iss`** (và `aud` khi nhiều API) | Token của hệ khác |
| **Khoá đủ dài** (HMAC-SHA256 ≥ 256 bit) | Secret kiểu "123456" brute-force offline từ một token |

Lab kiểm bằng test: token bị sửa hai ký tự cuối → 401.

## 6. Từ claim `roles` sang `ROLE_xxx`

**Ý chính:** mặc định claim `scope`/`scp` thành `SCOPE_xxx`; token mang `roles` thì cần `JwtAuthenticationConverter` để `hasRole` chạy.

```java
static JwtAuthenticationConverter jwtAuthenticationConverter() {
    JwtGrantedAuthoritiesConverter roles = new JwtGrantedAuthoritiesConverter();
    roles.setAuthoritiesClaimName("roles");   // claim "roles": ["HR"]
    roles.setAuthorityPrefix("ROLE_");        // -> ROLE_HR
    JwtAuthenticationConverter converter = new JwtAuthenticationConverter();
    converter.setJwtGrantedAuthoritiesConverter(roles);
    return converter;
}
```

:::pitfall[Nhét role vào claim scope]{level=mid}
**Scope** là quyền người dùng uỷ cho một client; **role** là việc người dùng được làm. Dùng claim riêng `roles` ngay từ đầu.
:::

::::deep[Scope và role, permission không vào token]
- Nhiều ví dụ ghi `"scope": "ADMIN USER"` để ăn theo cấu hình mặc định: chạy được nhưng lẫn khái niệm (scope: app này được đọc lịch của bạn). Chuyển sang IdP thật, token có cả hai, `SCOPE_ADMIN` lẫn với scope thật.
- Không đặt cả danh sách permission vào token: token phình to, đổi quyền phải chờ token hết hạn. Lab chỉ để role thô; permission tra ở server ([phần 2](/posts/refresh-token-xoay-vong-va-phan-quyen-spring)).
::::

## 7. 401 và 403 dạng JSON

**Ý chính:** lỗi ở tầng URL sinh trong filter, trước `DispatcherServlet`, nên `@RestControllerAdvice` không thấy; `AuthenticationEntryPoint` (401) và `AccessDeniedHandler` (403) trả ProblemDetail.

```java
@Override
public void commence(HttpServletRequest req, HttpServletResponse res, AuthenticationException ex) throws IOException {
    res.setHeader("WWW-Authenticate", "Bearer");
    write(res, 401, "Unauthorized", "Missing, invalid or expired access token");
}

@Override
public void handle(HttpServletRequest req, HttpServletResponse res, AccessDeniedException ex) throws IOException {
    write(res, 403, "Forbidden", "You do not have permission for " + req.getMethod() + " " + req.getRequestURI());
}
```

Gắn handler vào **cả** `oauth2ResourceServer(...)` (token sai) lẫn `exceptionHandling(...)` (không có token).

::::deep[Test 401 và nội dung body]
- Test trong lab: không token → 401, có `WWW-Authenticate: Bearer`, content type `application/problem+json`. Format lỗi chung và ProblemDetail: [xử lý lỗi Spring Boot](/posts/xu-ly-loi-spring-boot).
- Không đưa lý do (hết hạn, sai chữ ký) vào body 401: log ở server là đủ, client chỉ cần biết refresh hay đăng nhập lại.
::::

## 8. CORS cho SPA và chỗ giữ access token

**Ý chính:** CORS đúng origin, cho header `Authorization` và `allowCredentials(true)` (gửi cookie refresh); access token giữ trong **bộ nhớ** JS.

```java
CorsConfiguration cfg = new CorsConfiguration();
cfg.setAllowedOrigins(origins);                 // đúng origin, không "*" khi có credentials
cfg.setAllowedMethods(List.of("GET", "POST", "PUT", "PATCH", "DELETE"));
cfg.setAllowedHeaders(List.of("Authorization", "Content-Type"));
cfg.setAllowCredentials(true);
cfg.setMaxAge(3600L);
```

`.cors(Customizer.withDefaults())` trong chain cho preflight `OPTIONS` qua **trước** khi bị đòi token.

:::pitfall[Lưu access token vào localStorage]{level=mid}
Một lỗi XSS là script đọc `localStorage` và gửi token đi. Access token 15 phút trong biến JS, refresh token trong cookie `HttpOnly`.
:::

::::deep[Preflight và chỗ giữ token]
- Thiếu `.cors(...)`, trình duyệt báo lỗi CORS dù Postman vẫn gọi được (giải thích ở [bài web và HTTP](/posts/web-va-rest-api)).
- Nhiều sơ đồ đăng nhập kết thúc bằng "client lưu token vào localStorage", nhiều khi ngay sau phần khuyên không làm vậy.
- Mất token khi F5 thì gọi `/refresh`; JS không đọc được cookie `HttpOnly`. XSS vẫn gọi API thay người dùng khi họ còn mở trang, nhưng không mang token đi dùng chỗ khác.
::::

## 9. Lab: đã chạy gì

**Ý chính:** lab HR API (Spring Boot 4.0.3, JDK 21, H2) chạy `mvn test`: 29 test, 28 qua, 1 bỏ qua (Testcontainers PostgreSQL, máy không có Docker engine).

| Kiểm | Kết quả |
| --- | --- |
| `POST /api/v1/auth/login` (profile `dev`) | 200 kèm `Set-Cookie: refresh_token=...; Path=/api/v1/auth; HttpOnly; Secure; SameSite=Strict` |
| `GET /api/v1/users/1` không token | 401, `WWW-Authenticate: Bearer` |
| Test tích hợp (`@SpringBootTest` + MockMvc) | Sai mật khẩu, token bị sửa → 401; token từ login gọi được API |

::::deep[Senior sẽ làm khác gì ở lab này]
- **Nhiều service**: chuyển sang RS256/ES256 với JWKS, xoay khoá theo `kid`; HS256 buộc mọi service giữ secret ký được token.
- **Kiểm `aud`**: thêm `JwtClaimValidator` cho audience khi có hơn một API dùng chung issuer.
- **Rate limit** endpoint login (theo IP và theo email) và khoá tạm sau nhiều lần sai; BCrypt chậm là cố ý nhưng cũng là chỗ bị DoS.
- **Audit log** đăng nhập thành công/thất bại, không log mật khẩu hay token.
- **Không tự phát token** nếu tổ chức đã có IdP: API chỉ cần `spring.security.oauth2.resourceserver.jwt.issuer-uri`.
- **Test bảo mật bằng test**: các trường hợp `alg: none`, token hết hạn (inject `Clock`), issuer khác, đều nên có test tự động.
::::

## Ghi nhớ

- [ ] Vẽ được thứ tự filter từ request tới controller, chỉ ra chỗ sinh 401 và 403.
- [ ] Tắt CSRF an toàn chỉ khi token đi trong header.
- [ ] `JwtDecoder` kiểm ba điều: thuật toán cố định, `iss`, khoá đủ dài.
- [ ] HS256 không hợp cho nhiều service: dùng IdP với RS256 + JWKS.
- [ ] `JwtAuthenticationConverter` để `hasRole` chạy với claim `roles`.
- [ ] `@RestControllerAdvice` không bắt 401/403 ở tầng filter.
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
