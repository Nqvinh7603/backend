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

**Encoding** chỉ đổi định dạng, **hashing** là một chiều, **encryption** cần khoá để **đọc**, **signing** cần khoá để **ký**. JWT thường chỉ được ký, nên **payload ai cũng đọc được**.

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

## 1. Bốn thứ khác nhau thế nào?

Giống gửi thư: encoding là viết bằng chữ khác (ai cũng dịch được), hashing là dấu vân tay của thư, encryption là khoá thư trong hộp, signing là đóng dấu đỏ để biết thư thật.

| Kỹ thuật | Cần khoá? | Bảo vệ gì |
|---|---|---|
| Encoding (Base64) | không | không gì cả |
| Hashing (SHA-256) | không | phát hiện thay đổi vô tình |
| Encryption (AES) | có, để đọc | bí mật |
| Signing (HMAC, RSA) | có, để tạo | chống sửa, chứng minh nguồn gốc |

## 2. Payload JWT có bí mật không?

Không. JWT ký (JWS) chỉ Base64URL payload; ai cầm token cũng decode và đọc được số CCCD, email. Chữ ký chỉ chống sửa, không giấu.

## Câu hỏi nối tiếp

- **Đối xứng hay bất đối xứng an toàn hơn?** Cả hai an toàn nếu đúng thuật toán; bất đối xứng hợp khi nhiều bên cần kiểm tra.
- **Mật khẩu thì dùng gì?** Hash chậm có salt như bcrypt, Argon2, không dùng SHA-256 thuần.
- **Bẫy:** "JWT đã ký nên dữ liệu bên trong được giữ bí mật." Ký chỉ chống sửa; muốn giấu phải mã hoá (JWE).
