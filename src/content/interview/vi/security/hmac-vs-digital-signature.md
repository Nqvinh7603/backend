---
title: "HMAC khác hash thường và chữ ký số thế nào, và vì sao đã có HTTPS vẫn cần ký request?"
level: mid
access: pro
order: 140
subtopic: foundations
tier: extended
tags: [hmac, digital-signature, tls]
posts: [ma-hoa-hash-va-chu-ky-so]
related: [encoding-hashing-encryption-signing, webhook-replay-protection-secret-rotation]
quiz:
  question: "Webhook gửi kèm `sha256(secret + body)` để bên nhận kiểm tra. Vấn đề là gì và nên dùng gì?"
  options:
    - "Không vấn đề, SHA-256 đủ mạnh nên ghép secret là an toàn"
    - "Tự chế dễ dính length extension; dùng HMAC chuẩn, so constant-time"
    - "Nên đổi sang MD5 để nhanh hơn với body lớn"
    - "Chỉ cần HTTPS là đủ, có thể bỏ chữ ký đi"
  answer: 1
  why: "`sha256(secret + message)` dính length extension attack: biết hash là nối thêm dữ liệu được mà không cần secret. HMAC miễn nhiễm; HTTPS chỉ bảo vệ đường truyền, không bảo vệ chính thông điệp."
  wrong:
    - "SHA-256 mạnh ở chống va chạm, nhưng ai biết hash vẫn tính tiếp được hash của body có nối thêm dữ liệu."
    - "MD5 cũng dính length extension, lại còn bị phá về va chạm. Vấn đề ở đây không phải tốc độ."
    - "HTTPS chỉ bảo vệ đường truyền, không cho biết ai gửi. Ai biết URL webhook cũng POST tới được."
---

## Trả lời ngắn

**Hash thường** ai cũng tính được nên không chứng minh nguồn gốc. **HMAC** cần **bí mật chung** hai bên; **chữ ký số** ký bằng **private key**, ai cũng kiểm được bằng public key.

```mermaid
flowchart TD
  M["Thông điệp"] --> H["Hash: ai cũng tính"]
  M --> HM["HMAC: secret chung"]
  M --> SG["Chữ ký: private key"]
  HM -->|"ai kiểm được"| B1["Chỉ bên có secret"]
  SG -->|"ai kiểm được"| B2["Ai có public key"]
```

**3 ý phải nói:**

1. Không tự chế `sha256(secret + body)`.
2. So chữ ký theo constant-time.
3. HTTPS không thay được ký thông điệp.

## 1. Sao không dùng `sha256(secret + message)`?

Bị **length extension attack**: biết hash là nối thêm dữ liệu vào thông điệp mà vẫn ra hash hợp lệ, không cần biết secret. HMAC được thiết kế để chống việc này.

```java
Mac mac = Mac.getInstance("HmacSHA256");
mac.init(new SecretKeySpec(secret, "HmacSHA256"));
boolean ok = MessageDigest.isEqual(mac.doFinal(rawBody), received);   // so constant-time
```

## 2. HMAC hay chữ ký số?

Giống HMAC là mật khẩu chung hai người biết; chữ ký số là chữ ký tay: chỉ bạn ký được, ai cũng so được.

| | HMAC | Chữ ký số (RS256, ES256) |
|---|---|---|
| Khoá | một bí mật chung | private ký, public kiểm |
| Chống chối bỏ | không | có |
| Hợp với | webhook 1–1 | nhiều bên kiểm tra (JWKS) |

## 3. Đã HTTPS sao vẫn ký?

TLS chỉ bảo vệ trên đường truyền và kết thúc ở proxy; ký bảo vệ chính thông điệp, kèm timestamp để chống gửi lại.

## Câu hỏi nối tiếp

- **Ký trên dữ liệu nào?** Trên raw body bytes, không trên JSON đã parse lại.
- **Vì sao so constant-time?** So từng byte rồi dừng sớm làm lộ thời gian, kẻ gian đoán dần được chữ ký.
- **Bẫy:** "Có HTTPS thì không cần ký webhook." HTTPS không chứng minh ai gửi và không chống gửi lại.
