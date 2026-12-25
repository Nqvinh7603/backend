---
title: "OAuth 2.0 khác OpenID Connect thế nào, và vì sao authorization code flow cần PKCE?"
level: mid
access: pro
order: 460
subtopic: spring-security-oauth
tags: [oauth2, oidc, pkce]
posts: [phan-quyen-rbac-sso-va-oauth2]
related: [sso-logout-account-linking, resource-server-jwt-validation-checklist, spa-token-storage-cookie-flags]
quiz:
  question: "Authorization code bị lộ qua log trên đường redirect. Với PKCE, kẻ lấy được code có đổi được ra token không?"
  options:
    - "Có, vì code là đủ để gọi `/token`"
    - "Có, nếu biết `code_challenge` đã gửi lúc `/authorize`"
    - "Không, vì thiếu `code_verifier` gốc để khớp challenge"
    - "Không, vì code đã bị `state` khoá theo session"
  answer: 2
  why: "IdP chỉ đổi code khi `SHA256(code_verifier)` khớp `code_challenge`; verifier nằm ở client, không đi qua redirect. Biết challenge cũng không suy ngược ra verifier, còn `state` là để chống CSRF trên callback."
  wrong:
    - "Có PKCE thì `/token` đòi thêm `code_verifier`. Chỉ có code là bị từ chối."
    - "Challenge là hash SHA-256 của verifier nên không suy ngược được, mà `/token` đòi chính verifier."
    - "Kết luận đúng nhưng lý do sai: `state` chỉ giúp client chống CSRF ở callback, IdP không kiểm nó khi đổi code."
---

## Trả lời ngắn

**OAuth 2.0** là **uỷ quyền**: cấp **access token** gọi API. **OpenID Connect** thêm **ID token** cho biết ai đăng nhập. **PKCE** làm **code bị lộ cũng vô dụng**.

```mermaid
sequenceDiagram
  participant C as Client
  participant I as IdP
  C->>I: /authorize + code_challenge, state
  I-->>C: redirect với code, state
  C->>I: /token + code + code_verifier
  I->>I: SHA256 verifier khớp challenge?
  I-->>C: access token, ID token
```

**3 ý phải nói:**

1. Access token để gọi API, ID token để biết user.
2. `state` chống CSRF, `nonce` chống gửi lại.
3. Implicit và password grant đã bỏ.

## 1. Authorization code + PKCE chạy thế nào?

Giống gửi đồ ở quầy: bạn giữ nửa tấm vé (verifier), quầy giữ hình chiếu của nó (challenge). Ai nhặt được phiếu nhận đồ (code) mà không có nửa vé thì không lấy được đồ.

- App tạo `code_verifier` ngẫu nhiên, gửi `code_challenge = SHA256(verifier)`.
- User đăng nhập ở IdP, app nhận `code` qua redirect.
- App đổi `code` + `code_verifier` lấy token; IdP kiểm hash khớp.

## 2. `state` và `nonce` để làm gì?

| Tham số | Chống |
|---|---|
| `state` | CSRF trên callback: kẻ gian cài code của họ vào session của bạn |
| `nonce` | dùng lại ID token cũ |

## 3. Grant nào còn dùng?

- **Authorization code + PKCE**: mọi app có user.
- **Client credentials**: service gọi service.
- Implicit và password grant: đã bỏ trong OAuth 2.1.

## Câu hỏi nối tiếp

- **Spring Security dùng thế nào?** `oauth2Login(...)` cho đăng nhập, `oauth2ResourceServer(...)` cho API nhận token.
- **Dùng access token để biết user được không?** Không nên; dùng ID token hoặc endpoint userinfo.
- **Bẫy:** "Biết `code_challenge` là đổi được code." Không suy ngược được verifier từ hash.
