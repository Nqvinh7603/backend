---
title: "Triển khai authentication và authorization bằng JWT trong Spring Security từ đầu đến cuối thế nào?"
level: mid
access: pro
order: 440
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
    - "Quên một controller là endpoint đó không được bảo vệ, và URL rule hay `@PreAuthorize` không có user nào để kiểm."
    - "Payload chỉ là Base64URL, client sửa `sub` hay role tuỳ ý. Chỉ kiểm chữ ký mới biết token đúng là mình phát."
---

## Trả lời ngắn

`/auth/login` kiểm mật khẩu rồi phát token bằng `JwtEncoder`. Các API khác nhận token qua `oauth2ResourceServer(o -> o.jwt(...))`, phân quyền bằng URL rule và `@PreAuthorize`. Cả hai phần đều có sẵn trong Spring Security.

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

## 1. `/auth/login` kiểm mật khẩu và phát access token

`AuthenticationManager` tìm user, so mật khẩu với hash trong DB. Sai thì ném exception và không có token nào được tạo. Đúng thì đoạn code dưới đưa tên user, role và hạn 15 phút vào JWT, rồi `JwtEncoder` ký lại.

```java
Authentication auth = authManager.authenticate(new UsernamePasswordAuthenticationToken(user, pass));
JwtClaimsSet claims = JwtClaimsSet.builder().subject(auth.getName())
    .expiresAt(Instant.now().plus(15, MINUTES)).claim("roles", roles(auth)).build();
return jwtEncoder.encode(JwtEncoderParameters.from(claims)).getTokenValue();
```

## 2. Resource server kiểm token và gắn quyền

Khi `GET /orders` tới kèm header `Authorization: Bearer ...`, filter có sẵn của Spring Security gọi `JwtDecoder` kiểm chữ ký và `exp`. Token hỏng thì trả 401 trước khi vào controller.

Mặc định Spring chỉ đọc quyền từ claim `scope` hoặc `scp`. Token ở trên dùng `roles`, nên phải cấu hình `JwtAuthenticationConverter` để đổi thành authority `ROLE_...`. Sau đó URL rule chặn theo khu vực như `/admin/**`, còn `@PreAuthorize` kiểm những quyền phụ thuộc dữ liệu.

## 3. Lỗi bảo mật thường gặp khi tự phát JWT

- Chỉ decode mà không verify: client sửa `roles` trong payload là thành admin.
- Token sống nhiều ngày: bị lộ thì dùng được tới lúc hết hạn. Nên giữ token ngắn và thêm refresh token thu hồi được.
- Để số điện thoại, địa chỉ trong payload: payload chỉ là Base64URL, ai cầm token cũng đọc được.

## Câu hỏi nối tiếp

- **Đăng xuất thế nào?** Thu hồi refresh token; access token ngắn tự hết hạn.
- **Khoá ký để đâu?** RSA private key trong Vault/KMS; API khác chỉ cần public key.
- **Bẫy:** Quên cấu hình converter thì token vẫn hợp lệ nhưng user không có role nào, và mọi chỗ kiểm `hasRole` đều trả 403.
