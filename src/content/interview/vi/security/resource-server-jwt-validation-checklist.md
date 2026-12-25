---
title: "Resource server phải kiểm gì khi verify JWT, và khi nào tự phát HS256 là đủ, khi nào cần IdP?"
level: senior
access: pro_only
order: 480
subtopic: spring-security-oauth
tier: extended
tags: [jwt, resource-server, spring-security, idp]
posts: [spring-security-rest-jwt-resource-server, xac-thuc-session-cookie-va-jwt]
related: [spring-security-filter-chain-jwt-filter, jwt-revocation-logout-all-devices, oauth2-vs-oidc-authorization-code-pkce, spring-security-jwt-login-end-to-end]
quiz:
  question: "Resource server verify RS256 nhưng chọn thuật toán theo `alg` trong header. Kẻ tấn công đổi `alg` sang HS256 và ký bằng public key. Chặn thế nào?"
  options:
    - "Kiểm `exp` chặt hơn, clock skew bằng 0"
    - "Giữ public key bí mật, không công bố JWKS"
    - "Thêm claim `aud` vào mọi token"
    - "Ghim thuật toán phía server: `jwsAlgorithm(RS256)`"
  answer: 3
  why: "Algorithm confusion: server lấy public key làm secret HMAC nên chữ ký giả vẫn khớp. Server phải cố định thuật toán và khoá, không tin header; public key vốn công khai nên giấu nó không giải quyết gì."
  wrong:
    - "Kẻ tấn công tự ký token nên ghi `exp` bao nhiêu cũng được. `exp` chỉ giới hạn tuổi của token thật."
    - "Public key sinh ra để công bố, các service khác cần JWKS để verify. Lỗi nằm ở chỗ tin `alg` trong header."
    - "Payload do kẻ tấn công tự viết nên điền `aud` đúng được. Chữ ký giả vẫn qua."
---

## Trả lời ngắn

Kiểm **chữ ký với thuật toán và khoá cố định ở server** (không tin `alg` trong header), **`exp`/`nbf`**, **`iss`**, **`aud`**. Nhiều service thì dùng **IdP**.

```mermaid
flowchart TD
  T["JWT tới"] --> A["Thuật toán ghim sẵn<br/>chặn alg none"]
  A --> K["Khoá từ JWKS theo kid"]
  K --> C["exp, nbf, skew ≤ 60s"]
  C --> I["iss đúng, aud chứa API"]
  I --> OK["Tạo Authentication"]
```

**3 ý phải nói:**

1. Ghim thuật toán, chặn đổi RS256 sang HS256.
2. Khoá lấy từ JWKS của issuer tin cậy.
3. HS256 thì mọi bên kiểm đều ký được.

## 1. Algorithm confusion là gì?

Giống kiểm tra con dấu mà để người nộp tự chọn cách kiểm: họ chọn cách dễ nhất cho mình. Server lấy thuật toán từ header thì kẻ gian đổi RS256 sang HS256 và dùng public key (vốn công khai) làm secret để ký.

```java
NimbusJwtDecoder.withJwkSetUri(jwksUri).jwsAlgorithm(SignatureAlgorithm.RS256).build();
```

## 2. Checklist production gồm gì?

- Chữ ký: thuật toán ghim sẵn, khoá theo `kid` từ JWKS.
- `exp`, `nbf` với clock skew ≤ 60 giây.
- `iss` đúng issuer, `aud` đúng API này.
- HS256 thì secret ≥ 256 bit.

## 3. HS256 tự phát hay IdP?

| | HS256 tự phát | IdP + RS256 |
|---|---|---|
| Hợp khi | một API + frontend của mình | nhiều service, SSO, MFA |
| Rủi ro | lộ một service là ký được token | chỉ IdP giữ private key |
| Xoay khoá | phải deploy | theo `kid`, không deploy |

## Câu hỏi nối tiếp

- **Claim nào thành quyền?** `scope` thành `SCOPE_xxx`; claim tuỳ chỉnh cần `JwtAuthenticationConverter`.
- **Vì sao cần clock skew?** Đồng hồ các máy lệch vài giây, không có thì token mới phát có thể bị từ chối.
- **Bẫy:** "Giấu public key là chống được tấn công." Public key vốn công khai; phải ghim thuật toán.
