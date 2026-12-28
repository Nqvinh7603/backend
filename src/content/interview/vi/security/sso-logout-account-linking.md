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

Dùng IdP trung tâm (Keycloak, Okta) với OIDC + PKCE, mỗi app giữ session riêng. Đăng xuất phải xoá session của cả app lẫn IdP. Không tự gộp tài khoản theo email.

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

## 1. Cookie `Domain=example.com` bị lộ qua một subdomain

Bản ghi DNS của `promo.example.com` còn trỏ tới một dịch vụ đã huỷ. Ai đăng ký lại dịch vụ đó sẽ chiếm được subdomain. Nếu SSO dùng cookie `Domain=example.com`, trình duyệt gửi cookie đăng nhập tới đó, dù có `HttpOnly`.

Dùng IdP thì mỗi app có cookie host-only riêng, không gửi sang app khác.

## 2. Đăng xuất phải xoá session app, session IdP và token

1. Huỷ session của app và xoá cookie.
2. Chuyển user tới `end_session_endpoint` của IdP. Bỏ bước này thì bấm "Đăng nhập" là vào thẳng, không hỏi mật khẩu.
3. IdP báo các app khác huỷ session, và refresh token bị thu hồi.

Ở bước 3 nên chọn back-channel logout: IdP gọi thẳng server của từng app. Front-channel dùng iframe, dễ hỏng khi cookie bên thứ ba bị chặn.

## 3. Không tự gộp tài khoản Google và GitHub có cùng email

Email trùng chưa chứng minh được cùng một người. Nếu một IdP không xác minh email, kẻ tấn công khai email của nạn nhân ở đó là vào được tài khoản đã gộp.

Mỗi danh tính cần lưu theo cặp `(iss, sub)`. Email trùng thì user phải đăng nhập tài khoản cũ rồi tự bấm liên kết.

## Câu hỏi nối tiếp

- **Mỗi app một cookie thì phải nhập mật khẩu nhiều lần?** Không; session IdP còn thì đăng nhập app khác không hỏi lại.
- **`email_verified` có đủ để gộp không?** Không; mỗi IdP kiểm email theo cách khác nhau.
- **Bẫy:** Lấy email làm khoá định danh thì user đổi email ở Google là mất tài khoản, ai nhận lại email cũ sẽ vào được.
