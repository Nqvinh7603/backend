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

Kiểm chữ ký bằng thuật toán và khoá cấu hình sẵn ở server, không theo `alg` trong header. Sau đó kiểm `exp`/`nbf`, `iss`, `aud`. Nhiều service thì dùng IdP.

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

## 1. Algorithm confusion: token RS256 bị đổi thành HS256

Kẻ tấn công sửa header thành `"alg": "HS256"`, tự viết payload, rồi ký HMAC bằng public key của bạn. Public key ai cũng tải được. Server chọn thuật toán theo header sẽ lấy public key đó làm secret HMAC, tính ra cùng chữ ký và chấp nhận token giả.

Cách chặn là khai cố định thuật toán ở server:

```java
NimbusJwtDecoder.withJwkSetUri(jwksUri).jwsAlgorithm(SignatureAlgorithm.RS256).build();
```

Token ghi thuật toán khác, kể cả `none`, bị từ chối.

## 2. Các trường phải kiểm trước khi tin token

- Chữ ký: thuật toán đã ghim, khoá chọn theo `kid` trong JWKS.
- `exp`, `nbf`: cho lệch đồng hồ tối đa 60 giây.
- `iss`: đúng issuer mình tin.
- `aud`: có tên API này, để token cấp cho API khác không dùng được ở đây.

Decoder ở đoạn code trên chỉ kiểm chữ ký và thời hạn; phải thêm validator cho `iss` và `aud`.

## 3. Tự phát token HS256 hay dùng IdP với RS256

Một API phục vụ frontend của chính mình thì HS256 là đủ, với secret ngẫu nhiên ít nhất 256 bit. Nhược điểm: service nào biết secret để kiểm thì cũng phát được token.

Khi có nhiều service, SSO hoặc MFA thì dùng IdP. Chỉ IdP giữ private key, các API lấy public key từ JWKS, xoay khoá không cần deploy lại.

## Câu hỏi nối tiếp

- **Claim nào thành quyền?** `scope` thành `SCOPE_xxx`; claim tuỳ chỉnh cần `JwtAuthenticationConverter`.
- **Vì sao cần clock skew?** Đồng hồ các máy lệch vài giây, token vừa phát có thể bị từ chối.
- **Bẫy:** Giấu public key không chặn được algorithm confusion, lại làm các service khác không có khoá để kiểm token.
