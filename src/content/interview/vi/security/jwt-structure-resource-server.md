---
title: "JWT có cấu trúc thế nào, và Spring Security OAuth2 Resource Server xử lý một JWT ra sao?"
level: mid
access: free
order: 320
subtopic: sessions-tokens
tags: [jwt, spring-security, resource-server, oauth2]
posts: [spring-security-rest-jwt-resource-server, xac-thuc-session-cookie-va-jwt]
related: [resource-server-jwt-validation-checklist, encoding-hashing-encryption-signing, spring-security-filter-chain-jwt-filter]
---

## Trả lời ngắn

JWT dạng thường gặp (JWS) gồm **ba phần base64url nối bằng dấu chấm**: `header.payload.signature`. **Header** ghi thuật toán (`alg`) và mã khoá (`kid`); **payload** chứa **claims** như `iss`, `sub`, `aud`, `exp`, `scope`; **signature** là chữ ký trên hai phần đầu. Payload **chỉ được mã hoá base64, không bị giấu**: ai cũng đọc được. Trong Spring, `oauth2ResourceServer(o -> o.jwt(...))` bật `BearerTokenAuthenticationFilter`, dùng **`JwtDecoder`** để verify chữ ký và claim, rồi đổi claim thành **authority**.

## 1. Ba phần trông thế nào?

```text
eyJhbGciOiJSUzI1NiIsImtpZCI6ImsxIn0      ← {"alg":"RS256","kid":"k1"}
.eyJpc3MiOiJodHRwczovL2lkLnNob3Audm4iLCJzdWIiOiI0MiIsImV4cCI6MTc5NTAwMDAwMH0
                                         ← {"iss":"https://id.shop.vn","sub":"42","exp":1795000000}
.MEUCIQ...                               ← chữ ký RS256 trên "header.payload"
```

| Claim | Nghĩa |
|---|---|
| `iss` | Ai phát token |
| `sub` | Token nói về ai (user id) |
| `aud` | Token dành cho API nào |
| `exp`, `nbf`, `iat` | Hết hạn, chưa được dùng trước, phát lúc (giây Unix) |
| `jti` | Mã riêng của token, dùng cho denylist |
| `scope` / `scp` | Quyền client được uỷ |

## 2. Cấu hình resource server tối thiểu?

```yaml
spring.security.oauth2.resourceserver.jwt:
  issuer-uri: https://id.shop.vn          # tìm JWKS và kiểm iss
  audiences: orders-api                    # kiểm aud
```

```java
@Bean
SecurityFilterChain api(HttpSecurity http) throws Exception {
    return http.authorizeHttpRequests(a -> a
                .requestMatchers(HttpMethod.GET, "/orders/**").hasAuthority("SCOPE_orders.read")
                .anyRequest().authenticated())
        .oauth2ResourceServer(o -> o.jwt(Customizer.withDefaults()))
        .build();
}
```

## 3. Một request đi qua những bước nào?

1. `BearerTokenAuthenticationFilter` lấy token từ `Authorization: Bearer ...`.
2. `JwtAuthenticationProvider` gọi `JwtDecoder`: lấy public key theo `kid` từ JWKS (có cache), verify chữ ký, kiểm `exp`, `nbf`, `iss`, `aud`.
3. `JwtAuthenticationConverter` đổi `scope` thành authority `SCOPE_...`.
4. Đặt `JwtAuthenticationToken` vào `SecurityContext`; `AuthorizationFilter` kiểm luật.
5. Lỗi: **401** kèm header `WWW-Authenticate: Bearer error="invalid_token"`; thiếu quyền: **403**.

## Tóm tắt

- JWT = header.payload.signature, base64url.
- Payload đọc được: không bỏ dữ liệu nhạy cảm vào.
- `issuer-uri` + `audiences` là cấu hình tối thiểu đúng.
- `JwtDecoder` verify; converter đổi `scope` thành `SCOPE_` authority.

## Câu hỏi nối tiếp

- **Muốn dùng claim `roles` cho `hasRole`?** `authorities-claim-name: roles` và `authority-prefix: ROLE_` (thuộc tính Boot) hoặc cấu hình `JwtGrantedAuthoritiesConverter`.
- **Muốn payload không ai đọc được?** Dùng JWE (token mã hoá), hoặc opaque token + introspection.
- **Bẫy:** "Có `issuer-uri` thì app gọi IdP lúc khởi động, IdP sập là app không lên." Spring Security trì hoãn việc tìm JWKS tới request đầu tiên có JWT.

::::deep[Đọc thông tin user trong controller và test không cần IdP]
```java
@GetMapping("/me")
Map<String, Object> me(@AuthenticationPrincipal Jwt jwt) {
    return Map.of("userId", jwt.getSubject(), "scopes", jwt.getClaimAsStringList("scope"));
}

// Test: không cần IdP, tự tạo Jwt giả
mockMvc.perform(get("/orders/1").with(jwt().authorities(new SimpleGrantedAuthority("SCOPE_orders.read"))))
       .andExpect(status().isOk());
```

`jwt()` thuộc `SecurityMockMvcRequestPostProcessors`, bỏ qua bước giải mã nên test nhanh; muốn test cả bước verify thì dựng IdP thật bằng Testcontainers (Keycloak) cho một vài test tích hợp.

Khoá xoay vòng: IdP công bố khoá mới trong JWKS trước khi ký bằng nó; gặp `kid` lạ, decoder tải lại JWKS. Vì vậy không cần deploy lại service khi xoay khoá.
::::
