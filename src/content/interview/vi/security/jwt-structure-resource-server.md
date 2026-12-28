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

JWT có dạng `header.payload.signature`, ba phần viết bằng Base64URL nên ai cũng đọc được payload; chữ ký chỉ chống sửa. Resource server kiểm chữ ký, `iss`, `aud`, `exp` rồi mới xét quyền.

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

## 1. Các trường trong header và payload của JWT

Dán một access token vào công cụ decode JWT, bạn sẽ thấy các trường này:

| Phần | Chứa gì |
|---|---|
| Header | `alg` (thuật toán ký), `kid` (khoá nào) |
| Payload | `iss` (ai phát), `sub` (user), `aud` (cho API nào), `exp`, `scope` |
| Signature | chữ ký trên header + payload |

Đổi một ký tự trong payload thì chữ ký không còn khớp, và API trả 401.

## 2. `JwtDecoder` kiểm token trước khi vào controller

`BearerTokenAuthenticationFilter` lấy token khỏi header `Authorization` và đưa cho `JwtDecoder`. Decoder nhìn `kid`, chọn public key tương ứng trong JWKS của IdP, kiểm chữ ký rồi tới các claim. Token hợp lệ thì `scope` được đổi thành authority để `AuthorizationFilter` so với luật của endpoint.

Cả quá trình này chỉ cần public key. API không gọi IdP cho từng request.

## 3. Thiếu `audiences` thì token của API khác vẫn hợp lệ

```yaml
spring.security.oauth2.resourceserver.jwt:
  issuer-uri: https://idp.example.com      # tìm khoá công khai, kiểm iss
  audiences: orders-api                     # kiểm aud: token phát cho đúng API này
```

Giả sử `reports-api` dùng chung IdP. Token của nó có cùng `iss` và cùng khoá ký, nên nếu chỉ khai `issuer-uri` thì `orders-api` cũng chấp nhận. Dòng `audiences` chặn trường hợp này.

## Câu hỏi nối tiếp

- **`scope` thành quyền thế nào?** `scope: "orders:read"` thành authority `SCOPE_orders:read`.
- **IdP đổi khoá ký thì sao?** Gặp `kid` lạ, resource server tải lại JWKS để lấy khoá mới.
- **Bẫy:** Tin vào chữ ký hợp lệ mà không xem `aud`. Chữ ký chỉ cho biết IdP nào đã phát token, không cho biết token dành cho API nào.
