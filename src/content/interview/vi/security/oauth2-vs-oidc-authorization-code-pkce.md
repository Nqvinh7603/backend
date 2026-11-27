---
title: "OAuth 2.0 khác OpenID Connect thế nào, và vì sao authorization code flow cần PKCE?"
level: mid
access: pro
order: 130
tags: [oauth2, oidc, pkce]
posts: [phan-quyen-rbac-sso-va-oauth2]
related: [sso-logout-account-linking, resource-server-jwt-validation-checklist, spa-token-storage-cookie-flags]
---

## Trả lời ngắn

OAuth 2.0 là giao thức ủy quyền: cấp access token để client gọi API thay mặt user, không nói user là ai. OpenID Connect là lớp xác thực trên OAuth 2.0: thêm scope `openid`, ID token (JWT chứa `sub`, `iss`, `aud`, `nonce`) và endpoint `userinfo`. PKCE chống việc kẻ tấn công chặn được authorization code rồi đổi lấy token, bằng cách buộc client chứng minh nó chính là bên đã khởi tạo luồng.

## Giải thích sâu

### Authorization code + PKCE

1. Client sinh `code_verifier` ngẫu nhiên, gửi `code_challenge = BASE64URL(SHA256(verifier))` cùng `state` (và `nonce` với OIDC) tới `/authorize`.
2. User đăng nhập ở IdP, IdP redirect về `redirect_uri?code=...&state=...`.
3. Client gửi `code` + `code_verifier` tới `/token`. IdP băm lại verifier, khớp challenge mới cấp token.

Code có thể lộ qua custom URL scheme trên mobile, log, Referer. Không có verifier thì code vô dụng. OAuth 2.1 (vẫn là draft của IETF) bắt buộc PKCE cho mọi client, kể cả confidential client; implicit flow và password grant bị loại bỏ. RFC 9700 (1/2025) đã cấm password grant, và Spring Security 7 gỡ hẳn grant này.

### `state` và `nonce`

- `state`: chống CSRF trên callback — kẻ tấn công không thể ép nạn nhân hoàn tất luồng bằng code của chính hắn.
- `nonce`: nằm trong ID token, chống replay ID token.

### Trong Spring Security `oauth2Login()`

- `OAuth2UserService` (`DefaultOAuth2UserService`) dùng cho provider thuần OAuth2 như GitHub: gọi user-info endpoint lấy thuộc tính.
- `OidcUserService` dùng khi có scope `openid`: verify ID token (chữ ký, `iss`, `aud`, `exp`, `nonce`) rồi mới tuỳ chọn gọi userinfo.
- Access token của provider nằm trong `OAuth2AuthorizedClientService`, mặc định **in-memory**. Chạy 3 instance thì request rơi vào instance khác sẽ không thấy token, session cũng vậy → dùng Spring Session (Redis) và `JdbcOAuth2AuthorizedClientService`.

## Mẹo trả lời / Câu hỏi nối tiếp

- Nối tiếp: "Dùng access token để biết user là ai được không?" → không; access token dành cho resource server, `aud` có thể không phải client của bạn — dùng ID token.
- Ý ghi điểm: kể đúng các grant còn dùng: authorization code + PKCE (user), client credentials (service-to-service), device code (TV/CLI).
- Nhắc kiểm `redirect_uri` khớp chính xác, không wildcard — open redirect là nguồn lộ code phổ biến.
- **Hiểu lầm thường gặp:** "Đăng nhập bằng OAuth2" — đăng nhập là việc của OIDC; OAuth2 trơn cho xác thực dễ bị token substitution.
