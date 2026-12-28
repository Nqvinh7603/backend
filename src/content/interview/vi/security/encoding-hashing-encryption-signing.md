---
title: "Encoding, hashing, encryption và signing khác nhau thế nào? Payload JWT có bí mật không?"
level: junior
access: free
order: 120
subtopic: foundations
tags: [cryptography, jwt, hashing]
posts: [ma-hoa-hash-va-chu-ky-so, xac-thuc-session-cookie-va-jwt, spring-security-rest-jwt-resource-server]
related: [hmac-vs-digital-signature, password-storage-bcrypt-argon2, resource-server-jwt-validation-checklist]
quiz:
  question: "Server phát JWT (HS256) có số CCCD của user trong payload. Ai đọc được số đó?"
  options:
    - "Bất kỳ ai cầm token, vì payload chỉ là Base64URL"
    - "Chỉ server có secret, vì token đã được ký"
    - "Không ai, vì HS256 mã hoá payload"
    - "Chỉ client nào có public key của server"
  answer: 0
  why: "JWS chỉ ký, không mã hoá: chữ ký chống sửa, còn payload decode Base64URL là đọc được. Ký và mã hoá là hai việc khác nhau, nên đừng để dữ liệu nhạy cảm trong payload."
  wrong:
    - "Secret chỉ cần để tạo và kiểm chữ ký. Đọc payload thì chỉ cần decode Base64URL, không cần khoá nào."
    - "HS256 là HMAC-SHA256, một thuật toán ký, không mã hoá gì. Token được mã hoá là JWE."
    - "HS256 là khoá đối xứng nên không có public key nào, và đọc payload vốn không cần khoá."
---

## Trả lời ngắn

Encoding chỉ đổi định dạng, hashing là một chiều, encryption cần khoá để đọc, signing cần khoá để ký. JWT thường chỉ được ký nên ai cũng đọc được payload.

```mermaid
flowchart TD
  Q{"Bạn cần gì?"} -->|"đổi định dạng"| E["Encoding: Base64"]
  Q -->|"so sánh, một chiều"| H["Hashing: SHA-256"]
  Q -->|"giữ bí mật"| C["Encryption: AES-GCM"]
  Q -->|"chống sửa, nguồn gốc"| S["Signing: HMAC, ECDSA"]
```

**3 ý phải nói:**

1. Base64 không phải bảo mật.
2. Hash thuần không chứng minh nguồn gốc.
3. Không để dữ liệu nhạy cảm trong JWT.

## 1. Decode payload JWT không cần khoá

Lấy phần giữa của một JWT, đưa vào Base64 decoder là số CCCD hiện ra:

```java
String payload = "eyJzdWIiOiI0MiIsImNjY2QiOiIwMDEwOTkwMTIzNDUifQ";
new String(Base64.getUrlDecoder().decode(payload));
// {"sub":"42","cccd":"001099012345"}
```

Đoạn code không dùng secret nào, vì Base64URL là encoding. Loại JWT hay gặp là JWS: server ký lên header và payload để phát hiện sửa đổi, còn nội dung vẫn để mở. Muốn giấu nội dung thì dùng JWE, hoặc đơn giản hơn là chỉ để user ID trong token.

## 2. Hash phát hiện thay đổi, chữ ký cho biết ai tạo

SHA-256 của một file giúp bạn biết file có bị hỏng lúc tải không. Nhưng kẻ sửa file cũng tính lại được hash mới, vì SHA-256 không cần khoá.

HMAC và chữ ký số thêm khoá vào bước này. Với HMAC, hai bên giữ chung một secret. Với RSA hay ECDSA, bên phát ký bằng private key, còn ai có public key cũng kiểm được.

## 3. AES-GCM dành cho dữ liệu phải đọc lại

Số tài khoản ngân hàng cần hiện lại cho kế toán thì mã hoá bằng AES-GCM và giữ khoá ngoài DB. Mật khẩu thì không bao giờ cần đọc lại, nên dùng hàm băm chậm.

## Câu hỏi nối tiếp

- **Đối xứng hay bất đối xứng an toàn hơn?** Cả hai đều an toàn nếu chọn đúng thuật toán. Bất đối xứng tiện khi nhiều bên cần kiểm chữ ký.
- **Mật khẩu thì dùng gì?** bcrypt hoặc Argon2, có salt. SHA-256 thuần quá nhanh nên dễ bị đoán thử.
- **Bẫy:** Thấy JWT có chữ ký rồi yên tâm bỏ email, số CCCD vào payload. Token lọt vào log là các dữ liệu đó lọt theo.
