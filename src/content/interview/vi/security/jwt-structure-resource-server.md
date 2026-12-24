---
title: "JWT có cấu trúc thế nào, và Spring Security OAuth2 Resource Server xử lý một JWT ra sao?"
level: mid
access: pro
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
  wrong:
    - "`issuer-uri` chỉ lo khoá ký, `iss` và thời hạn. `aud` phải cấu hình thêm mới được kiểm."
    - "Chữ ký chỉ chứng minh IdP đã phát token, không nói token dành cho API nào. Việc đó là của `aud`."
    - "JWKS là của IdP chứ không phải của từng API. Mọi API cùng IdP kiểm bằng cùng một bộ khoá."
---

## Trả lời ngắn

JWT là **`header.payload.signature`**, ba phần mã hoá **base64url**: payload **ai cũng đọc được**, chữ ký chỉ chống sửa. Resource server phải kiểm **chữ ký, `iss`, `aud`, `exp`**.

```mermaid
flowchart TD
  R["Authorization: Bearer ..."] --> F["BearerTokenAuthenticationFilter"]
  F --> D["JwtDecoder: khoá theo kid<br/>chữ ký, exp, iss, aud"]
  D -->|"hỏng"| U["401 invalid_token"]
  D -->|"hợp lệ"| C["scope thành SCOPE_ authority"]
  C --> Z["AuthorizationFilter kiểm luật"]
```

**3 ý phải nói:**

1. Không để dữ liệu nhạy cảm trong payload.
2. Cấu hình cả `issuer-uri` lẫn `audiences`.
3. Token hỏng: 401; thiếu quyền: 403.

## 1. Ba phần trông thế nào?

Giống phong bì có dán tem niêm phong: thông tin ghi ngoài phong bì ai cũng đọc được, tem chỉ cho biết phong bì chưa bị bóc sửa.

| Phần | Chứa gì |
|---|---|
| Header | `alg` (thuật toán ký), `kid` (khoá nào) |
| Payload | `iss` (ai phát), `sub` (user), `aud` (cho API nào), `exp`, `scope` |
| Signature | chữ ký trên header + payload |

## 2. Spring Resource Server cấu hình thế nào?

```yaml
spring.security.oauth2.resourceserver.jwt:
  issuer-uri: https://idp.example.com      # tìm khoá công khai, kiểm iss
  audiences: orders-api                     # kiểm aud: token phát cho đúng API này
```

Thiếu `audiences` thì token phát cho API khác cùng IdP vẫn được chấp nhận, vì cùng khoá ký.

## Câu hỏi nối tiếp

- **`scope` thành quyền thế nào?** Spring đổi `scope` thành authority `SCOPE_xxx`.
- **Khoá ký đổi thì sao?** Resource server tải lại JWKS theo `kid`.
- **Bẫy:** "Chỉ cần `issuer-uri` là đủ." Không kiểm `aud` thì token của API khác cũng lọt.
