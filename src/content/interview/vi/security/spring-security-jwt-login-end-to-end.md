---
title: "Triển khai authentication và authorization bằng JWT trong Spring Security từ đầu đến cuối thế nào?"
level: mid
access: pro
order: 420
subtopic: spring-security-oauth
tags: [spring-security, jwt, authentication, authorization]
posts: [spring-security-rest-jwt-resource-server, refresh-token-xoay-vong-va-phan-quyen-spring]
related: [jwt-structure-resource-server, resource-server-jwt-validation-checklist, spring-security-filter-chain-jwt-filter, refresh-token-rotation-reuse-detection]
quiz:
  question: "Tự xây đăng nhập JWT trong Spring Boot: `/auth/login` phát token bằng `JwtEncoder`. Các API khác nên nhận và verify token thế nào?"
  options:
    - "Tự viết `OncePerRequestFilter` parse và verify JWT"
    - "Verify token trong từng controller bằng `JwtDecoder`"
    - "Đọc claim trong payload, khỏi verify vì token do mình phát"
    - "Dùng `oauth2ResourceServer().jwt()` để verify chữ ký và `exp`"
  answer: 3
  why: "Resource server có sẵn verify chữ ký, `exp` và đổi claim thành authority, ít chỗ sai hơn filter tự viết hay code rải ở controller. Không verify thì ai cũng sửa được payload."
---

## Trả lời ngắn

Chia hai nửa và **dùng đồ có sẵn**: **phát token** ở `/auth/login` (`AuthenticationManager` kiểm mật khẩu, **`JwtEncoder`** ký token ngắn), **nhận token** bằng **`oauth2ResourceServer().jwt()`**. Phân quyền bằng `authorizeHttpRequests` cho URL và **`@PreAuthorize`** cho method.

```mermaid
sequenceDiagram
  participant C as Client
  participant L as /auth/login
  participant R as Resource server
  C->>L: user, password
  L->>L: AuthenticationManager, JwtEncoder
  L-->>C: access_token 900s
  C->>R: GET /orders, Bearer token
  R->>R: JwtDecoder, authorities, @PreAuthorize
```

**3 ý phải nói:**

1. Phát: **`AuthenticationManager` + `JwtEncoder`**, access token **5–15 phút**; không tự viết filter JWT.
2. Nhận: **`oauth2ResourceServer().jwt()`** verify chữ ký, `exp`; converter đổi claim `roles` thành authority **`ROLE_`**.
3. URL rule cho quyền thô, **`@PreAuthorize`** cho quyền theo dữ liệu; nhiều service hay cần SSO/MFA thì thay nửa phát token bằng **IdP**.

## 1. Luồng tổng thể?

```text
POST /auth/login {user, pass} → AuthenticationManager → JwtEncoder → {access_token, 900s}
GET /orders  Authorization: Bearer <token>
   → BearerTokenAuthenticationFilter → JwtDecoder (chữ ký, exp) → authorities → @PreAuthorize
```

## 2. Phát token ở endpoint login?

```java
@PostMapping("/auth/login")
TokenResponse login(@RequestBody LoginRequest req) {
    Authentication auth = authManager.authenticate(
        UsernamePasswordAuthenticationToken.unauthenticated(req.username(), req.password()));
    Instant now = Instant.now();
    var claims = JwtClaimsSet.builder()
        .issuer("https://api.shop.vn").subject(auth.getName()).audience(List.of("shop-api"))
        .issuedAt(now).expiresAt(now.plus(Duration.ofMinutes(15)))
        .claim("roles", auth.getAuthorities().stream().map(GrantedAuthority::getAuthority)
                            .filter(a -> a.startsWith("ROLE_")).map(a -> a.substring(5)).toList())
        .build();
    var header = JwsHeader.with(MacAlgorithm.HS256).build();
    return new TokenResponse(encoder.encode(JwtEncoderParameters.from(header, claims)).getTokenValue(), 900);
}   // sai mật khẩu: BadCredentialsException → 401
```

Lọc chỉ lấy `ROLE_*` vì từ Spring Security 7, `getAuthorities()` còn chứa authority yếu tố xác thực như `FACTOR_PASSWORD`.

## 3. Nhận token và phân quyền?

```java
@Bean
SecurityFilterChain api(HttpSecurity http) throws Exception {
    var roles = new JwtGrantedAuthoritiesConverter();
    roles.setAuthoritiesClaimName("roles");
    roles.setAuthorityPrefix("ROLE_");
    var converter = new JwtAuthenticationConverter();
    converter.setJwtGrantedAuthoritiesConverter(roles);

    return http.csrf(c -> c.disable())                    // chỉ vì token đi bằng header, không cookie
        .sessionManagement(s -> s.sessionCreationPolicy(SessionCreationPolicy.STATELESS))
        .authorizeHttpRequests(a -> a.requestMatchers("/auth/login").permitAll()
                                     .requestMatchers("/admin/**").hasRole("ADMIN")
                                     .anyRequest().authenticated())
        .oauth2ResourceServer(o -> o.jwt(j -> j.jwtAuthenticationConverter(converter)))
        .build();
}

@PreAuthorize("hasRole('ADMIN') or #customerId == authentication.name")   // cần @EnableMethodSecurity
public List<OrderDto> ordersOf(String customerId) { ... }
```

## 4. Những lỗi hay gặp khi tự triển khai?

- **Token sống quá lâu** (vài ngày) mà không có refresh token: lộ một lần là mất quyền kiểm soát cả tuần.
- **Secret yếu hoặc nằm trong Git**: HS256 cần khoá ngẫu nhiên ≥ 256 bit, đọc từ secret manager.
- **Nhét dữ liệu nhạy cảm vào payload**: payload chỉ là base64, ai cầm token cũng đọc được.
- **Không kiểm `aud`/`iss`**: token phát cho hệ thống khác dùng chung khoá vẫn lọt qua.
- **Trả 500 thay vì 401/403**: `@ExceptionHandler(Exception.class)` nuốt `AccessDeniedException`.
- **Quên quyền theo dữ liệu**: có role USER là xem được đơn của mọi người (IDOR).

## Câu hỏi nối tiếp

- **Token hết hạn thì sao?** Refresh token lưu cookie `HttpOnly`, xoay vòng mỗi lần dùng; xem câu riêng.
- **Vì sao không tự viết `JwtAuthenticationFilter`?** Dễ quên kiểm `alg`, `exp`, xử lý lỗi sai chuẩn, đăng ký filter hai lần.
- **Bẫy:** "Tắt CSRF là chuẩn cho mọi API JWT." Chỉ đúng khi token không nằm trong cookie; để token trong cookie thì phải bật lại chống CSRF.

::::deep[Bean khoá, encoder, decoder và AuthenticationManager (Spring Security 7)]
```java
@Bean SecretKey jwtKey(@Value("${app.jwt.secret}") String base64) {          // ≥ 256 bit, từ secret manager
    return new SecretKeySpec(Base64.getDecoder().decode(base64), "HmacSHA256");
}
@Bean JwtEncoder jwtEncoder(SecretKey key) { return NimbusJwtEncoder.withSecretKey(key).build(); }  // 7.0+

@Bean JwtDecoder jwtDecoder(SecretKey key) {
    var d = NimbusJwtDecoder.withSecretKey(key).macAlgorithm(MacAlgorithm.HS256).build();
    d.setJwtValidator(new DelegatingOAuth2TokenValidator<>(
        JwtValidators.createDefaultWithIssuer("https://api.shop.vn"),
        new JwtClaimValidator<List<String>>("aud", a -> a != null && a.contains("shop-api"))));
    return d;
}

@Bean AuthenticationManager authManager(UserDetailsService users, PasswordEncoder encoder) {
    var provider = new DaoAuthenticationProvider(users);
    provider.setPasswordEncoder(encoder);
    return new ProviderManager(provider);
}
```

Khi chuyển sang IdP: xoá endpoint login, `JwtEncoder`, `JwtDecoder` và bean khoá; thay bằng `spring.security.oauth2.resourceserver.jwt.issuer-uri`. Phần phân quyền giữ nguyên, đó là lợi ích của việc dùng resource server ngay từ đầu.
::::
