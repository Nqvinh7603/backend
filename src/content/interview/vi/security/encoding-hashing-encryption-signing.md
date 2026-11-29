---
title: "Encoding, hashing, encryption và signing khác nhau thế nào? Payload JWT có bí mật không?"
level: junior
access: free
order: 120
subtopic: foundations
tags: [cryptography, jwt, hashing]
posts: [ma-hoa-hash-va-chu-ky-so, xac-thuc-session-cookie-va-jwt, spring-security-rest-jwt-resource-server]
related: [hmac-vs-digital-signature, password-storage-bcrypt-argon2, resource-server-jwt-validation-checklist]
---

## Trả lời ngắn

**Encoding** (Base64, URL encoding) chỉ **đổi định dạng**, ai cũng decode được, không bảo mật gì. **Hashing** là **một chiều**, dùng kiểm toàn vẹn hoặc so sánh. **Encryption** hai chiều, **có khoá mới đọc được**: bảo vệ bí mật. **Signing** (HMAC, RSA/ECDSA) chứng minh dữ liệu **không bị sửa và do ai tạo**. JWT thông thường (JWS) chỉ được ký và Base64URL-encode, nên **payload ai cũng đọc được**.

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

## Tóm tắt

- Encoding: đổi định dạng, không bảo mật.
- Hashing: một chiều, không khoá.
- Encryption: có khoá, giữ bí mật; signing: có khoá, chứng minh nguồn gốc.
- JWT (JWS) đọc được: không chứa dữ liệu nhạy cảm.

## Câu hỏi nối tiếp

- **Hash có phải "mã hoá một chiều"?** Không nên gọi vậy; hash không có khoá và không giải mã được.
- **Hash thuần chứng minh nguồn gốc được không?** Không: kẻ tấn công sửa dữ liệu rồi tính lại hash; cần HMAC hoặc chữ ký.
- **Rủi ro thực tế lớn nhất?** Quản lý khoá (KMS, rotation), không phải độ mạnh thuật toán.
- **Bẫy:** "JWT được mã hoá nên chứa thông tin nhạy cảm được." Base64 không phải mã hoá.
