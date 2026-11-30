---
title: "Thiết kế SSO thế nào cho đúng: cookie domain cha, đăng xuất, và gộp tài khoản theo email?"
level: senior
access: pro
order: 450
subtopic: spring-security-oauth
tags: [sso, oidc, logout, account-linking]
posts: [phan-quyen-rbac-sso-va-oauth2]
related: [oauth2-vs-oidc-authorization-code-pkce, jwt-revocation-logout-all-devices, spa-token-storage-cookie-flags]
---

## Trả lời ngắn

**SSO** (đăng nhập một lần) là đăng nhập ở một **Identity Provider** rồi dùng được nhiều ứng dụng. Cách đúng: **IdP trung tâm** (Keycloak, Entra ID, Okta) với **OIDC authorization code + PKCE**, mỗi app giữ **phiên host-only của riêng mình**. **Đăng xuất** phải xử lý cả phiên app, phiên toàn cục ở IdP và token đã phát. **Không tự động gộp tài khoản chỉ dựa trên email.**

## 1. SSO bằng cookie domain cha có gì sai?

`Domain=example.com` gửi cookie tới mọi subdomain nên "chạy được", nhưng:

- **Biên tin cậy quá rộng**: subdomain nào (kể cả bị takeover, hay app marketing kém an toàn) cũng đọc được và ghi đè token (cookie tossing).
- **Không sang được domain khác**, không hỗ trợ đối tác.
- **Các app dính nhau** qua DB phiên chung; logout, MFA, khoá tài khoản phải tự làm.

## 2. Đăng xuất trong SSO gồm mấy lớp?

1. **Phiên app**: huỷ session, xoá cookie.
2. **Phiên IdP**: không huỷ thì user được đăng nhập lại ngay lần redirect sau. Dùng **RP-initiated logout** (`end_session_endpoint` + `id_token_hint`).
3. **App khác và token**: **OIDC Back-Channel Logout**, IdP gửi `logout_token` tới từng app; access token ngắn hạn, revoke refresh token. Front-channel (iframe) dễ hỏng vì trình duyệt chặn cookie bên thứ ba.

Spring Security hỗ trợ `OidcClientInitiatedLogoutSuccessHandler` và `oidcLogout().backChannel()`.

## 3. Đăng nhập Google rồi GitHub cùng email: có gộp không?

**Không gộp tự động.** Định danh là cặp **`(iss, sub)`**; email chỉ là thuộc tính, có thể đổi, có thể chưa xác minh. Gộp theo email → kẻ tấn công tạo tài khoản ở provider lỏng với email nạn nhân và **chiếm tài khoản**.

- Chỉ cân nhắc khi `email_verified = true` và provider đáng tin cho domain đó (GitHub không trả `email_verified` trong userinfo; phải gọi API email).
- **An toàn nhất**: liên kết chủ động khi user đã đăng nhập, hoặc xác nhận bằng phương thức cũ; audit và cho gỡ liên kết.

## Tóm tắt

- SSO đúng: IdP trung tâm + OIDC code + PKCE, phiên host-only mỗi app.
- Cookie domain cha: biên tin cậy quá rộng.
- Logout: phiên app + phiên IdP + back-channel cho app khác.
- Định danh là `(iss, sub)`, không phải email.

## Câu hỏi nối tiếp

- **SSO khác OAuth2 thế nào?** SSO là trải nghiệm; OIDC/SAML là giao thức hiện thực nó.
- **Một user nhiều identity lưu sao?** Bảng `user_identities(user_id, issuer, subject)` tách khỏi `users`.
- **Khách enterprise dùng SAML?** Vẫn phổ biến; IdP thường làm cầu nối SAML ↔ OIDC.
- **Bẫy:** "Logout ở app là xong." Phiên IdP còn sống thì user vào lại không cần mật khẩu.
