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

Server và app authenticator giữ chung một secret. Mỗi bên tự tính mã từ secret và thời gian hiện tại (RFC 6238, mỗi bước 30 giây), nên ra cùng mã mà không cần mạng.

| Bước | Việc |
|---|---|
| Đăng ký | Server sinh secret, hiện QR cho app quét |
| Xác nhận | User nhập mã đầu tiên để bật 2FA |
| Đăng nhập | Đúng password rồi mới hỏi mã |

**3 ý phải nói:**

1. Mã = HMAC(secret, bước thời gian).
2. Không cần SMS hay mạng.
3. App tự kiểm mã TOTP, thường bằng thư viện.

## 1. Mã TOTP tính từ secret và bước 30 giây

Từ 09:00:00 tới 09:00:29, số bước `T` không đổi nên điện thoại và server ra cùng một mã. Sang 09:00:30, `T` tăng 1 và mã đổi.

```text
T    = floor(unixTime / 30)
code = truncate(HMAC-SHA1(secret, T))   // thường lấy 6 chữ số
```

Đồng hồ có thể lệch vài giây, nên server thường chấp nhận thêm một bước liền kề.

## 2. Thêm bước kiểm TOTP vào luồng đăng nhập Spring

Tài liệu Spring Security (bản 7.2) không mô tả cơ chế TOTP dựng sẵn. "One-time token" trong đó là mã server sinh rồi gửi cho user, thường qua email, nên khác TOTP. Dùng thư viện TOTP rồi tự nối vào luồng đăng nhập:

1. Password đúng: chưa cấp phiên đầy đủ, user chỉ được gọi endpoint nhập mã.
2. Tính lại mã từ secret của user rồi so.
3. Mã đúng mới cấp session hoặc JWT.

## 3. Secret TOTP phải mã hoá, không hash

Lần đăng nhập nào server cũng cần secret gốc để tính mã, nên không hash một chiều như password được. Khoá giải mã để ngoài DB, chẳng hạn trong KMS, phòng khi lộ bản sao lưu DB.

## Câu hỏi nối tiếp

- **Mất điện thoại thì sao?** Dùng recovery code đã cấp lúc bật 2FA, mỗi mã một lần.
- **Chặn dò mã thế nào?** Giới hạn số lần nhập, và không nhận lại một mã đã dùng.
- **Bẫy:** Cấp JWT đầy đủ ngay sau bước password rồi mới hỏi mã thì 2FA vô dụng, vì client gọi thẳng API được.
