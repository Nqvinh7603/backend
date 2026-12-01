---
title: "OAuth 2.0 khác OpenID Connect thế nào, và vì sao authorization code flow cần PKCE?"
level: mid
access: pro
order: 430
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
    - "Không, vì code đã bị `state` khoá theo phiên"
  answer: 2
  why: "IdP chỉ đổi code khi `SHA256(code_verifier)` khớp `code_challenge`; verifier nằm ở client, không đi qua redirect. Biết challenge cũng không suy ngược ra verifier, còn `state` là để chống CSRF trên callback."
---

## Trả lời ngắn

**OAuth 2.0** là **uỷ quyền**: cấp **access token** để gọi API, không nói user là ai. **OpenID Connect** thêm lớp **xác thực**: scope `openid` và **ID token**. **PKCE** làm cho **authorization code bị chặn cũng vô dụng**.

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

1. **OAuth 2.0 → access token** (app được gọi API gì); **OIDC → ID token** (ai đang đăng nhập, có `sub`, `iss`, `aud`, `nonce`).
2. **PKCE**: `code_challenge = BASE64URL(SHA256(code_verifier))`; code lộ qua custom scheme, log, Referer mà **không có verifier thì vô dụng**.
3. **`state` chống CSRF** trên callback, **`nonce` chống replay** ID token; implicit và password grant **đã bỏ**.

## 1. Authorization code + PKCE chạy thế nào?

1. Client sinh `code_verifier` ngẫu nhiên, gửi `code_challenge = BASE64URL(SHA256(verifier))` cùng `state` (và `nonce` với OIDC) tới `/authorize`.
2. User đăng nhập ở IdP; IdP redirect về `redirect_uri?code=...&state=...`.
3. Client gửi `code` + `code_verifier` tới `/token`; IdP băm lại verifier, khớp challenge mới cấp token.

Code có thể lộ qua custom URL scheme trên mobile, log, Referer. **Không có verifier thì code vô dụng.**

## 2. `state` và `nonce` để làm gì?

- **`state`**: chống CSRF trên callback; kẻ tấn công không ép được nạn nhân hoàn tất luồng bằng code của hắn.
- **`nonce`**: nằm trong ID token, chống replay ID token.

## 3. Grant nào còn dùng?

| Grant | Dùng cho |
|---|---|
| Authorization code + PKCE | User đăng nhập (web, mobile, SPA) |
| Client credentials | Service-to-service |
| Device code | TV, CLI |
| ~~Implicit, password~~ | Đã bỏ |

OAuth 2.1 (vẫn là draft IETF) bắt buộc PKCE cho mọi client. **RFC 9700** (1/2025) đã cấm password grant, và **Spring Security 7** gỡ hẳn grant này.

## 4. Trong Spring Security `oauth2Login()` cần biết gì?

- **`DefaultOAuth2UserService`**: provider thuần OAuth2 như GitHub; gọi user-info lấy thuộc tính.
- **`OidcUserService`**: khi có scope `openid`; verify ID token (chữ ký, `iss`, `aud`, `exp`, `nonce`) rồi tuỳ chọn gọi userinfo.
- **`OAuth2AuthorizedClientService`** mặc định **in-memory**: chạy 3 instance thì request sang instance khác không thấy token, session cũng vậy. Dùng Spring Session (Redis) và `JdbcOAuth2AuthorizedClientService`.

## 5. OAuth 2.0 có những vai trò nào?

| Vai trò | Là ai | Ví dụ |
|---|---|---|
| Resource owner | Người sở hữu dữ liệu | User |
| Client | App muốn truy cập thay mặt user | Web app của bạn |
| Authorization server | Xác thực user, cấp token | Google, Keycloak |
| Resource server | API giữ dữ liệu, kiểm access token | Backend API |

`client_secret` chỉ nằm ở backend (confidential client); SPA và mobile không giữ được secret nên dựa vào PKCE.

## Câu hỏi nối tiếp

- **Dùng access token để biết user là ai?** Không; access token dành cho resource server, `aud` có thể không phải client của bạn. Dùng ID token.
- **`redirect_uri` cần kiểm sao?** Khớp chính xác, không wildcard; open redirect là nguồn lộ code phổ biến.
- **Confidential client có cần PKCE?** Có, theo khuyến nghị hiện tại (RFC 9700, OAuth 2.1).
- **Bẫy:** "Đăng nhập bằng OAuth2." Đăng nhập là việc của OIDC; OAuth2 trơn cho xác thực dễ bị token substitution (tráo token).

::::deep[JWT, OAuth2, OIDC: ba tầng, không thay thế nhau]
| | JWT | OAuth 2.0 | OpenID Connect |
|---|---|---|---|
| Là gì | Định dạng token có chữ ký | Khung uỷ quyền | Lớp xác thực trên OAuth 2.0 |
| Trả lời câu hỏi | "Token đóng gói thế nào?" | "App được phép gọi API gì?" | "Ai đang đăng nhập?" |
| Token chính | (chỉ là định dạng) | Access token | ID token (+ access token) |
| Đặc tả | RFC 7519 | RFC 6749 | OIDC Core 1.0 |

OAuth2 không bắt buộc access token là JWT (có thể là chuỗi opaque); ID token của OIDC thì luôn là JWT. Dễ nhớ: access token là **vé vào cửa** API, ID token là **thẻ căn cước** cho client đọc. "Đăng nhập bằng Google" là OIDC với authorization code + PKCE; nếu app cần gọi thêm Google API thì dùng kèm access token. Đừng tự viết authorization server: dùng Keycloak, Auth0, Cognito, Spring Authorization Server.
::::
