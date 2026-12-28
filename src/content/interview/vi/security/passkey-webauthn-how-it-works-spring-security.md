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
  why: "Với passkey, private key không bao giờ gửi tới server. Server chỉ lưu public key, thứ chỉ dùng để kiểm chữ ký. Không có private key thì không ký được challenge mới."
  wrong:
    - "Private key nằm trên thiết bị của user, server không bao giờ nhận được nó."
    - "Passkey không phải hash của một bí mật; không có gì để dò ngược."
    - "Hết hạn sau 30 giây là mã TOTP. Passkey là một cặp khoá dùng lâu dài."
---

## Trả lời ngắn

Passkey thay password bằng một cặp khoá: thiết bị giữ private key, server chỉ lưu public key. Đăng nhập là ký một challenge của server. Spring Security hỗ trợ từ 6.4.

| | Password | Passkey |
|---|---|---|
| Server lưu | Hash password | Public key |
| Lộ DB | Có thể bị dò | Không đăng nhập được |
| Site giả | Vẫn nhập được | Khoá gắn với domain |

**3 ý phải nói:**

1. Server không bao giờ nhận private key.
2. Mỗi lần đăng nhập ký challenge mới.
3. Khoá gắn với domain, chống phishing.

## 1. Đăng ký tạo cặp khoá, đăng nhập ký challenge

Khi user bấm "Tạo passkey", trình duyệt xin options từ server, trong đó có challenge, rồi gọi `navigator.credentials.create`. Thiết bị sinh cặp khoá, giữ private key và gửi public key lên server.

Lúc đăng nhập, trình duyệt lại xin options rồi gọi `navigator.credentials.get`. User quét vân tay hoặc nhập PIN, thiết bị ký challenge, server kiểm chữ ký bằng public key đã lưu. Ai lấy được bảng credential cũng chỉ có public key nên không ký được.

Passkey đồng bộ được giữa các máy của user, ví dụ qua iCloud Keychain, nhưng private key vẫn không gửi tới server.

## 2. Bật passkey bằng `http.webAuthn` trong Spring Security

```java
http.webAuthn(webAuthn -> webAuthn
    .rpId("example.com")
    .allowedOrigins("https://example.com"));
```

`rpId` là domain mà passkey gắn vào, `allowedOrigins` là các địa chỉ web được phép dùng. Spring Security có sẵn endpoint đăng ký `/webauthn/register` và đăng nhập `/login/webauthn`.

## 3. `UserCredentialRepository` mặc định mất dữ liệu khi restart

Bản mặc định giữ credential trong bộ nhớ. App restart là mất hết public key, user không đăng nhập bằng passkey được nữa. Production cần khai bean `JdbcUserCredentialRepository` để lưu xuống DB.

## Câu hỏi nối tiếp

- **Vì sao chống phishing?** Trình duyệt chỉ dùng passkey cho đúng domain đã đăng ký; site giả ở domain khác không xin được chữ ký.
- **Challenge để làm gì?** Mỗi lần một giá trị mới, nên chữ ký cũ không dùng lại được.
- **Bẫy:** Vân tay không được gửi lên server, nó chỉ mở khoá private key ngay trên thiết bị.
