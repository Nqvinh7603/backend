---
title: "Thiết kế SSO thế nào cho đúng: cookie domain cha, đăng xuất, và gộp tài khoản theo email?"
level: senior
access: pro_only
order: 490
subtopic: spring-security-oauth
tier: extended
tags: [sso, oidc, logout, account-linking]
posts: [phan-quyen-rbac-sso-va-oauth2]
related: [oauth2-vs-oidc-authorization-code-pkce, jwt-revocation-logout-all-devices, spa-token-storage-cookie-flags]
quiz:
  question: "User đăng nhập bằng Google lần đầu, email trùng với một tài khoản local đã có. Hệ thống nên xử lý thế nào?"
  options:
    - "Tự gộp vào tài khoản local vì cùng email"
    - "Không tự gộp; chỉ liên kết khi user đã đăng nhập tài khoản cũ"
    - "Gộp nếu username local trùng phần trước @ của email"
    - "Xoá tài khoản local cũ, tạo tài khoản mới theo Google"
  answer: 1
  why: "Định danh là `(iss, sub)`, không phải email; gộp theo email mở đường chiếm tài khoản qua một IdP hay email kém tin cậy. Liên kết phải do user chủ động sau khi đã chứng minh sở hữu tài khoản cũ."
  wrong:
    - "Cùng email chưa chắc cùng người: email ở một trong hai bên có thể chưa được xác minh, gộp là mở đường chiếm tài khoản."
    - "Phần trước @ ai cũng đặt trùng được: `an@gmail.com` và `an@yahoo.com` là hai người khác nhau."
    - "Xoá là mất hết dữ liệu và lịch sử của user, trong khi chưa ai chứng minh hai tài khoản là của cùng một người."
---

## Trả lời ngắn

SSO đúng là **IdP trung tâm** (Keycloak, Okta) với **OIDC + PKCE**, mỗi app **session riêng**. **Đăng xuất** xoá cả session app lẫn session IdP; **không gộp tài khoản theo email**.

```mermaid
flowchart TD
  U["User bấm Đăng xuất"] --> A["Huỷ phiên app<br/>xoá cookie"]
  A --> I["RP-initiated logout<br/>end_session_endpoint"]
  I --> B["Back-Channel Logout<br/>logout_token tới app khác"]
  B --> T["Revoke refresh token"]
```

**3 ý phải nói:**

1. Không dùng cookie domain cha.
2. Định danh là `(iss, sub)`, không phải email.
3. Liên kết tài khoản do user chủ động.

## 1. SSO bằng cookie domain cha có gì sai?

Giống dùng một chìa khoá mở mọi phòng trong toà nhà: một phòng bị chiếm (subdomain bị takeover) là kẻ gian đọc và ghi đè được cookie của mọi app.

## 2. Đăng xuất gồm mấy lớp?

| Lớp | Phải làm gì |
|---|---|
| Session app | xoá session của app |
| Session IdP | gọi endpoint logout của IdP, không thì đăng nhập lại ngay |
| Token | thu hồi refresh token |

Back-channel logout (IdP gọi server-to-server) đáng tin hơn front-channel bằng iframe, vì trình duyệt hay chặn cookie bên thứ ba.

## 3. Google và GitHub cùng email: có gộp không?

Không gộp tự động. Gộp theo email mở đường chiếm tài khoản qua một IdP kém tin cậy. User phải đăng nhập tài khoản cũ trước, rồi chủ động bấm liên kết.

## Câu hỏi nối tiếp

- **Mỗi app một cookie thế nào?** Cookie host-only cho từng app, đăng nhập lại qua IdP rất nhanh nhờ session IdP.
- **`email_verified` có đủ để gộp không?** Không; mỗi IdP kiểm email khác nhau.
- **Bẫy:** "Cùng email thì chắc chắn cùng người." Định danh thật là `(iss, sub)` của từng IdP.
