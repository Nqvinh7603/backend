---
title: "2FA bằng TOTP (Google Authenticator) hoạt động thế nào? Làm trong app Spring ra sao?"
level: mid
access: pro_only
order: 470
subtopic: spring-security-oauth
tier: extended
tags: [2fa, totp, mfa]
posts: [xac-thuc-session-cookie-va-jwt]
related: [spring-security-userdetailsservice-passwordencoder-login-flow, password-storage-bcrypt-argon2, passkey-webauthn-how-it-works-spring-security]
quiz:
  question: "Vì sao server kiểm được mã TOTP dù app authenticator không gửi gì lên server trước đó?"
  options:
    - "App authenticator gọi API của server mỗi 30 giây"
    - "Server gửi mã xuống điện thoại qua push rồi so lại"
    - "Hai bên giữ chung một secret và cùng tính mã từ thời gian hiện tại"
    - "Mã được ký bằng private key nằm trong điện thoại"
  answer: 2
  why: "TOTP (RFC 6238) tính mã từ secret chung và số bước thời gian hiện tại, mặc định 30 giây một bước. Server và app tính độc lập nhưng ra cùng mã, nên không cần kênh truyền nào."
  wrong:
    - "App authenticator chạy offline, không gọi server nào cả."
    - "Server gửi mã xuống là kiểu OTP qua SMS hay email, không phải TOTP."
    - "Ký bằng private key là cách của passkey (WebAuthn); TOTP dùng secret chung."
---

## Trả lời ngắn

Server và app authenticator giữ chung một **secret**. Cả hai tính mã từ secret và thời gian hiện tại (RFC 6238, mỗi bước 30 giây), nên ra cùng mã mà không cần mạng.

| Bước | Việc |
|---|---|
| Đăng ký | Server sinh secret, hiện QR cho app quét |
| Xác nhận | User nhập mã đầu tiên để bật 2FA |
| Đăng nhập | Đúng password rồi mới hỏi mã |

**3 ý phải nói:**

1. Mã = HMAC(secret, bước thời gian).
2. Không cần SMS hay mạng.
3. App tự kiểm mã TOTP, thường bằng thư viện.

## 1. Mã được tính thế nào?

```text
T    = floor(unixTime / 30)
code = truncate(HMAC-SHA1(secret, T))   // thường lấy 6 chữ số
```

Đồng hồ có thể lệch, nên server thường chấp nhận thêm một bước liền kề.

## 2. Gắn vào app Spring thế nào?

Tài liệu Spring Security (bản 7.2) không mô tả cơ chế TOTP dựng sẵn. "One-time token" của nó là mã server sinh rồi gửi cho user (thường là link qua email), khác TOTP. App tự kiểm mã, thường bằng một thư viện TOTP:

1. Đúng password: chưa cấp phiên đầy đủ.
2. Hỏi mã, tính lại từ secret của user, so.
3. Đúng mới cấp session hoặc JWT.

## 3. Lưu secret thế nào?

Mã hoá rồi lưu. Không hash được như password, vì server cần secret gốc để tính mã.

## Câu hỏi nối tiếp

- **Mất điện thoại thì sao?** Cấp recovery code dùng một lần ngay lúc bật 2FA.
- **Chặn dò mã thế nào?** Rate limit số lần nhập, và không nhận lại một mã đã dùng.
- **Bẫy:** "Hash secret TOTP như hash password." Hash rồi thì server không tính lại được mã.
