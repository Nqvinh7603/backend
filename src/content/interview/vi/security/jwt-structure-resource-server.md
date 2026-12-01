---
title: "JWT có cấu trúc thế nào, và Spring Security OAuth2 Resource Server xử lý một JWT ra sao?"
level: mid
access: free
order: 320
subtopic: sessions-tokens
tags: [jwt, spring-security, resource-server, oauth2]
posts: [spring-security-rest-jwt-resource-server, xac-thuc-session-cookie-va-jwt]
related: [resource-server-jwt-validation-checklist, encoding-hashing-encryption-signing, spring-security-filter-chain-jwt-filter, spring-security-jwt-login-end-to-end]
quiz:
  question: "Resource server Spring chỉ cấu hình `issuer-uri`. Một token hợp lệ cùng IdP nhưng phát cho API khác được gửi tới. Chuyện gì xảy ra?"
  options:
    - "Token qua bước xác thực, vì chưa có gì kiểm `aud`"
    - "Bị từ chối, vì `issuer-uri` tự kiểm luôn `aud`"
    - "Bị từ chối, vì chữ ký chỉ hợp lệ cho một API"
    - "Bị từ chối, vì mỗi API có JWKS với khoá riêng"
  answer: 0
  why: "`issuer-uri` chỉ tìm JWKS và kiểm `iss`; thiếu cấu hình `audiences` thì token phát cho API khác cùng IdP vẫn hợp lệ. Cùng IdP thì cùng khoá ký, nên chữ ký không phân biệt được API."
---

## Trả lời ngắn

JWT (JWS) là **`header.payload.signature`**, ba phần **base64url**: payload **ai cũng đọc được**, chữ ký chỉ chống sửa. Spring Resource Server lấy token từ header, **`JwtDecoder` verify** chữ ký và claim, rồi đổi `scope` thành **authority**.

```mermaid
flowchart TD
  R["Authorization: Bearer ..."] --> F["BearerTokenAuthenticationFilter"]
  F --> D["JwtDecoder: khoá theo kid<br/>chữ ký, exp, iss, aud"]
  D -->|"hỏng"| U["401 invalid_token"]
  D -->|"hợp lệ"| C["scope thành SCOPE_ authority"]
  C --> Z["AuthorizationFilter kiểm luật"]
```

**3 ý phải nói:**

1. **Header** có `alg`, `kid`; **payload** có claims `iss`, `sub`, `aud`, `exp`, `scope`; **không bỏ dữ liệu nhạy cảm** vào payload.
2. Cấu hình tối thiểu đúng: **`issuer-uri`** (tìm JWKS, kiểm `iss`) + **`audiences`** (kiểm `aud`).
3. Token hỏng → **401** kèm `WWW-Authenticate`; token đúng mà thiếu quyền → **403**.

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

## 2. Một request đi qua những bước nào?

Cấu hình tối thiểu chỉ cần `spring.security.oauth2.resourceserver.jwt.issuer-uri` (tìm JWKS, kiểm `iss`) và `audiences` (kiểm `aud`). Bean `SecurityFilterChain` đầy đủ ở câu [JWT trong Spring Security từ đầu đến cuối](/interview/security/spring-security-jwt-login-end-to-end/).

1. `BearerTokenAuthenticationFilter` lấy token từ `Authorization: Bearer ...`.
2. `JwtAuthenticationProvider` gọi `JwtDecoder`: lấy public key theo `kid` từ JWKS (có cache), verify chữ ký, kiểm `exp`, `nbf`, `iss`, `aud`.
3. `JwtAuthenticationConverter` đổi `scope` thành authority `SCOPE_...`.
4. Đặt `JwtAuthenticationToken` vào `SecurityContext`; `AuthorizationFilter` kiểm luật.
5. Lỗi: **401** kèm header `WWW-Authenticate: Bearer error="invalid_token"`; thiếu quyền: **403**.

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
