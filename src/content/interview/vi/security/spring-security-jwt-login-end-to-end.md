---
title: "Triển khai authentication và authorization bằng JWT trong Spring Security từ đầu đến cuối thế nào?"
level: mid
access: pro
order: 420
subtopic: spring-security-oauth
tier: extended
tags: [spring-security, jwt, authentication, authorization]
posts: [spring-security-rest-jwt-resource-server, refresh-token-xoay-vong-va-phan-quyen-spring]
related: [jwt-structure-resource-server, resource-server-jwt-validation-checklist, spring-security-filter-chain-jwt-filter, refresh-token-rotation-reuse-detection]
quiz:
  question: "Tự xây đăng nhập JWT trong Spring Boot: `/auth/login` phát token bằng `JwtEncoder`. Các API khác nên nhận và verify token thế nào?"
  options:
    - "Tự viết `OncePerRequestFilter` parse và verify JWT"
    - "Verify token trong từng controller bằng `JwtDecoder`"
    - "Đọc claim trong payload, khỏi verify vì token do mình phát"
    - "Dùng `oauth2ResourceServer(o -> o.jwt(...))` để verify chữ ký và `exp`"
  answer: 3
  why: "Resource server có sẵn verify chữ ký, `exp` và đổi claim thành authority, ít chỗ sai hơn filter tự viết hay code rải ở controller. Không verify thì ai cũng sửa được payload."
  wrong:
    - "Chạy được, nhưng phải tự lo chữ ký, `exp`, trả 401 và đổi claim thành authority. Sót một bước là thành lỗ hổng."
    - "Quên một controller là endpoint đó mở toang, và URL rule hay `@PreAuthorize` không có user nào để kiểm."
    - "Payload chỉ là Base64URL, client sửa `sub` hay role tuỳ ý. Chỉ kiểm chữ ký mới biết token đúng là mình phát."
---

## Trả lời ngắn

Chia hai nửa và **dùng đồ có sẵn**: **phát token** ở `/auth/login` bằng **`JwtEncoder`**, **nhận token** bằng **`oauth2ResourceServer(o -> o.jwt(...))`**. Phân quyền bằng URL rule và **`@PreAuthorize`**.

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

1. Access token sống 5–15 phút.
2. Không tự viết filter JWT.
3. Nhiều service, SSO thì dùng IdP.

## 1. Phát token ở endpoint login?

Giống quầy cấp thẻ ra vào: kiểm giấy tờ (mật khẩu) rồi in thẻ có hạn dùng, ký bằng con dấu công ty.

```java
Authentication auth = authManager.authenticate(new UsernamePasswordAuthenticationToken(user, pass));
JwtClaimsSet claims = JwtClaimsSet.builder().subject(auth.getName())
    .expiresAt(Instant.now().plus(15, MINUTES)).claim("roles", roles(auth)).build();
return jwtEncoder.encode(JwtEncoderParameters.from(claims)).getTokenValue();
```

## 2. Nhận token và phân quyền?

- `oauth2ResourceServer(o -> o.jwt(...))` tự kiểm chữ ký và `exp`.
- `JwtAuthenticationConverter` đổi claim `roles` thành authority `ROLE_...`.
- URL rule cho quyền thô (`/admin/**`), `@PreAuthorize` cho quyền theo dữ liệu.

## 3. Lỗi hay gặp khi tự làm?

- Không verify token, chỉ decode: ai cũng sửa được payload.
- Token sống quá lâu, không có refresh token để thu hồi.
- Để dữ liệu nhạy cảm trong payload.

## Câu hỏi nối tiếp

- **Đăng xuất thế nào?** Thu hồi refresh token; access token ngắn tự hết hạn.
- **Khoá ký để đâu?** RSA private key trong Vault/KMS; API khác chỉ cần public key.
- **Bẫy:** "Decode được payload là đã xác thực." Phải verify chữ ký, không thì ai cũng sửa được.
