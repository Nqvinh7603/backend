---
title: "Thiết kế SSO thế nào cho đúng: cookie domain cha, đăng xuất, và gộp tài khoản theo email?"
level: senior
access: pro
order: 190
tags: [sso, oidc, logout, account-linking]
posts: [phan-quyen-rbac-sso-va-oauth2]
related: [oauth2-vs-oidc-authorization-code-pkce, jwt-revocation-logout-all-devices, spa-token-storage-cookie-flags]
---

## Trả lời ngắn

SSO là đăng nhập một lần ở một Identity Provider rồi dùng được nhiều ứng dụng. Cách đúng là IdP trung tâm (Keycloak, Entra ID, Okta) với OIDC authorization code + PKCE, mỗi app giữ phiên host-only của riêng mình. Đăng xuất phải xử lý cả phiên app, phiên toàn cục ở IdP và token đã phát. Không tự động gộp tài khoản chỉ dựa trên email.

## Giải thích sâu

### SSO bằng cookie trên domain cha

`Domain=example.com` gửi cookie tới mọi subdomain nên "chạy được", nhưng:

- Biên tin cậy quá rộng: bất kỳ subdomain nào (kể cả bị takeover, hay một app marketing kém an toàn) đọc được và ghi đè token (cookie tossing).
- Không sang được domain khác, không hỗ trợ đối tác.
- Các app dính nhau qua DB phiên chung; logout, MFA, khoá tài khoản tự làm.

### Đăng xuất trong SSO

Ba lớp trạng thái:

1. **Phiên app**: huỷ session, xoá cookie.
2. **Phiên IdP**: nếu không huỷ, user bị đăng nhập lại ngay lần redirect sau. Dùng RP-initiated logout (`end_session_endpoint` + `id_token_hint`).
3. **App khác và token**: OIDC Back-Channel Logout — IdP gửi `logout_token` tới từng app; access token ngắn hạn, revoke refresh token. Front-channel (iframe) dễ hỏng do trình duyệt chặn cookie bên thứ ba.

Spring Security hỗ trợ `OidcClientInitiatedLogoutSuccessHandler` và `oidcLogout().backChannel()`.

### Google rồi GitHub cùng email: có gộp?

Không gộp tự động. Định danh là cặp `(iss, sub)`; email chỉ là thuộc tính có thể đổi, có thể chưa xác minh. Gộp chỉ theo email → kẻ tấn công tạo tài khoản ở provider lỏng với email nạn nhân và chiếm tài khoản. Chỉ cân nhắc khi `email_verified = true` và provider đáng tin cho domain đó (GitHub không trả `email_verified` trong userinfo; phải gọi API email). An toàn nhất: liên kết chủ động khi user đã đăng nhập, hoặc xác nhận bằng phương thức cũ; audit và cho gỡ liên kết.

## Mẹo trả lời / Câu hỏi nối tiếp

- Nối tiếp: "SSO khác OAuth2 thế nào?" → SSO là trải nghiệm; OIDC/SAML là giao thức hiện thực nó.
- Ý ghi điểm: nêu bảng `user_identities(user_id, issuer, subject)` tách khỏi `users` để một user có nhiều identity.
- Nhắc SAML vẫn phổ biến với khách hàng enterprise; IdP thường làm cầu nối SAML ↔ OIDC.
- **Hiểu lầm thường gặp:** "Logout ở app là xong" — phiên IdP còn sống thì user vào lại không cần mật khẩu.
