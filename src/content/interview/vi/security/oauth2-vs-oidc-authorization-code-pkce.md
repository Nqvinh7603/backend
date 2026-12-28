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

OAuth 2.0 cấp access token để gọi API thay user. OpenID Connect thêm ID token cho biết ai đăng nhập. Có PKCE thì code bị lộ không đổi được token.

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

## 1. PKCE chặn việc đổi code bị lộ

Sau khi user đăng nhập, IdP trả code qua URL redirect, dạng `/callback?code=abc&state=xyz`. URL này có thể nằm lại trong log của proxy. Nếu client không có secret, ai lấy được code chưa dùng sẽ đổi được token. PKCE chặn việc đó:

1. App tạo `code_verifier` ngẫu nhiên, gửi hash SHA-256 của nó làm `code_challenge` khi gọi `/authorize`.
2. App nhận `code` qua redirect.
3. App gửi `code` cùng `code_verifier` tới `/token`; IdP băm lại và so với challenge.

Verifier không xuất hiện trên URL redirect.

## 2. `state` bảo vệ callback, `nonce` bảo vệ ID token

Kẻ tấn công có thể lừa trình duyệt của bạn mở callback chứa code của họ. App chặn bằng cách so `state` trên callback với giá trị đã lưu trong session.

`nonce` được gửi lúc `/authorize` và nằm lại trong ID token. App từ chối token có `nonce` không khớp, nên ID token cũ không dùng lại được.

## 3. Chọn grant theo việc có user hay không

App có user đăng nhập thì dùng authorization code kèm PKCE, cả web, mobile lẫn SPA. Service gọi service, không có user, thì dùng client credentials. OAuth 2.1 bỏ implicit và password grant: implicit để token trên URL, password grant bắt app cầm mật khẩu của user.

## Câu hỏi nối tiếp

- **Spring Security dùng thế nào?** `oauth2Login(...)` cho đăng nhập, `oauth2ResourceServer(...)` cho API nhận token.
- **Dùng access token để biết user được không?** Không nên, vì nó dành cho API. Dùng ID token hoặc endpoint userinfo.
- **Bẫy:** Lo rằng lộ `code_challenge` là hỏng PKCE. Đó là hash SHA-256, không tính ngược ra verifier được.
