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
---

## Trả lời ngắn

**Encoding** chỉ đổi định dạng, **hashing** là một chiều, **encryption** cần khoá để **đọc** (giữ bí mật), **signing** cần khoá để **tạo** (chống sửa, chứng minh nguồn gốc). JWT thông thường chỉ được ký, nên **payload ai cũng đọc được**.

```mermaid
flowchart TD
  Q{"Bạn cần gì?"} -->|"đổi định dạng"| E["Encoding: Base64"]
  Q -->|"so sánh, một chiều"| H["Hashing: SHA-256"]
  Q -->|"giữ bí mật"| C["Encryption: AES-GCM"]
  Q -->|"chống sửa, nguồn gốc"| S["Signing: HMAC, ECDSA"]
```

**3 ý phải nói:**

1. **Encoding** ai cũng decode, không bảo mật gì; **hash thuần** không có khoá nên **không chứng minh nguồn gốc** (sửa rồi tính lại hash).
2. **Encryption** bảo vệ bí mật (AEAD thêm toàn vẹn); **signing** (HMAC, RSA/ECDSA) bảo vệ toàn vẹn + nguồn gốc.
3. JWT (**JWS**) chỉ ký + **Base64URL**: không để dữ liệu nhạy cảm trong payload.

## 1. Bốn thứ khác nhau thế nào?

| Kỹ thuật | Đảo ngược? | Cần khoá? | Bảo vệ |
|---|---|---|---|
| Encoding | Có, không cần khoá | Không | Không gì cả |
| Hashing (SHA-256) | Không | Không | Toàn vẹn (khi hash được bảo vệ) |
| Encryption (AES-GCM, RSA-OAEP) | Có, cần khoá | Có | Bí mật (+ toàn vẹn nếu AEAD) |
| Signing (HMAC, ECDSA) | Không áp dụng | Có | Toàn vẹn + nguồn gốc |

## 2. Payload JWT có bí mật không?

JWT gồm `header.payload.signature`, mỗi phần Base64URL. Chữ ký đảm bảo **không ai sửa claim mà không bị phát hiện**, nhưng **không che nội dung**: dán vào jwt.io là đọc được.

```text
eyJzdWIiOiJ1XzQyIn0  →  {"sub":"u_42"}   // chỉ là Base64URL
```

- Không đặt email, số điện thoại, CCCD, số dư vào payload; dùng `sub` là ID nội bộ khó đoán.
- Token nằm trong log, history, proxy: coi payload như **dữ liệu công khai**.
- Cần giấu nội dung: **JWE**, hoặc opaque token + introspection.

## 3. Đối xứng hay bất đối xứng an toàn hơn?

Không cái nào "an toàn hơn" về bản chất: AES-256 và RSA-3072/ECDSA P-256 đều đủ mạnh. Khác ở **phân phối khoá**:

- **Đối xứng**: nhanh, nhưng hai bên phải chia sẻ bí mật.
- **Bất đối xứng**: public key công khai được.
- **TLS** kết hợp cả hai: trao đổi khoá bất đối xứng, mã hoá dữ liệu đối xứng.

## Câu hỏi nối tiếp

- **Hash có phải "mã hoá một chiều"?** Không nên gọi vậy; hash không có khoá và không giải mã được.
- **Hash thuần chứng minh nguồn gốc được không?** Không: kẻ tấn công sửa dữ liệu rồi tính lại hash; cần HMAC hoặc chữ ký.
- **Rủi ro thực tế lớn nhất?** Quản lý khoá (KMS, rotation), không phải độ mạnh thuật toán.
- **Bẫy:** "JWT được mã hoá nên chứa thông tin nhạy cảm được." Base64 không phải mã hoá.
