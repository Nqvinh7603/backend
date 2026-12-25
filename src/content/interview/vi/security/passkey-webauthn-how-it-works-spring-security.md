---
title: "Passkey (WebAuthn) hoạt động thế nào? Spring Security hỗ trợ ra sao?"
level: senior
access: pro_only
order: 500
subtopic: spring-security-oauth
tier: extended
tags: [passkey, webauthn, passwordless]
posts: [xac-thuc-session-cookie-va-jwt]
related: [two-factor-totp-how-it-works-spring, password-storage-bcrypt-argon2, oauth2-vs-oidc-authorization-code-pkce]
quiz:
  question: "DB của một site dùng passkey bị lộ toàn bộ bảng credential. Kẻ tấn công đăng nhập thay user được không?"
  options:
    - "Được: bảng đó chứa private key của user"
    - "Không: server chỉ lưu public key, không ký được challenge"
    - "Được: chỉ cần dò ngược hash của passkey"
    - "Không: vì passkey hết hạn sau 30 giây"
  answer: 1
  why: "Với passkey, private key không rời thiết bị của user. Server chỉ lưu public key, thứ chỉ dùng để kiểm chữ ký. Không có private key thì không ký được challenge mới."
  wrong:
    - "Private key nằm trên thiết bị của user, server không bao giờ nhận được nó."
    - "Passkey không phải hash của một bí mật; không có gì để dò ngược."
    - "Hết hạn sau 30 giây là mã TOTP. Passkey là một cặp khoá dùng lâu dài."
---

## Trả lời ngắn

Passkey thay password bằng một cặp khoá. **Private key** nằm trên thiết bị, server chỉ lưu **public key**. Đăng nhập là ký một challenge của server. Spring Security hỗ trợ từ 6.4.

| | Password | Passkey |
|---|---|---|
| Server lưu | Hash password | Public key |
| Lộ DB | Có thể bị dò | Không đăng nhập được |
| Site giả | Vẫn nhập được | Khoá gắn với domain |

**3 ý phải nói:**

1. Private key không rời thiết bị.
2. Mỗi lần đăng nhập ký challenge mới.
3. Khoá gắn với domain, chống phishing.

## 1. Hai luồng chính là gì?

- **Đăng ký:** trình duyệt gọi `navigator.credentials.create`, thiết bị sinh cặp khoá, public key gửi lên server.
- **Đăng nhập:** trình duyệt gọi `navigator.credentials.get`, thiết bị ký challenge, server kiểm bằng public key.

Cả hai đều bắt đầu bằng việc xin options (có challenge) từ server.

## 2. Cấu hình Spring Security thế nào?

```java
http.webAuthn(webAuthn -> webAuthn
    .rpId("example.com")
    .allowedOrigins("https://example.com"));
```

`rpId` là domain của site. Spring Security có sẵn endpoint đăng ký `/webauthn/register` và đăng nhập `/login/webauthn`.

## 3. Credential lưu ở đâu?

Trong `UserCredentialRepository`. Mặc định là in-memory, mất khi restart; production dùng bản JDBC.

## Câu hỏi nối tiếp

- **Vì sao chống phishing?** Trình duyệt chỉ dùng passkey cho đúng domain đã đăng ký; site giả ở domain khác không xin được chữ ký.
- **Challenge để làm gì?** Mỗi lần một giá trị mới, nên chữ ký cũ không dùng lại được.
- **Bẫy:** "Vân tay được gửi lên server." Vân tay chỉ mở khoá private key ngay trên thiết bị.
