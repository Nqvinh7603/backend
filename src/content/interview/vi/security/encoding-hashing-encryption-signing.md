---
title: "Encoding, hashing, encryption và signing khác nhau thế nào? Payload JWT có bí mật không?"
level: junior
access: free
order: 20
tags: [cryptography, jwt, hashing]
posts: [ma-hoa-hash-va-chu-ky-so, xac-thuc-session-cookie-va-jwt, spring-security-rest-jwt-resource-server]
related: [hmac-vs-digital-signature, password-storage-bcrypt-argon2, resource-server-jwt-validation-checklist]
---

## Trả lời ngắn

Encoding (Base64, URL encoding) chỉ đổi định dạng, ai cũng decode được, không bảo mật gì. Hashing là một chiều, dùng để kiểm toàn vẹn hoặc so sánh. Encryption hai chiều, có khoá mới đọc được — bảo vệ tính bí mật. Signing (HMAC, RSA/ECDSA) chứng minh dữ liệu không bị sửa và do ai tạo. JWT thông thường (JWS) chỉ được ký và Base64URL-encode, nên payload ai cũng đọc được.

## Giải thích sâu

| | Đảo ngược? | Cần khoá? | Bảo vệ |
|---|---|---|---|
| Encoding | Có, không cần khoá | Không | Không gì cả |
| Hashing (SHA-256) | Không | Không | Toàn vẹn (khi hash được bảo vệ) |
| Encryption (AES-GCM, RSA-OAEP) | Có, cần khoá | Có | Bí mật (+ toàn vẹn nếu AEAD) |
| Signing (HMAC, ECDSA) | Không áp dụng | Có | Toàn vẹn + nguồn gốc |

### JWT

JWT gồm `header.payload.signature`, mỗi phần Base64URL. Chữ ký đảm bảo không ai sửa được claim mà không bị phát hiện, nhưng không che giấu nội dung: dán vào jwt.io là đọc được. Vì vậy:

- Không đặt email, số điện thoại, CCCD, số dư vào payload; dùng `sub` là ID nội bộ khó đoán.
- Token nằm trong log, browser history, proxy — coi payload như dữ liệu công khai.
- Cần giấu nội dung thì dùng JWE, hoặc opaque token + introspection.

### Đối xứng hay bất đối xứng an toàn hơn?

Không cái nào "an toàn hơn" về bản chất: AES-256 và RSA-3072/ECDSA P-256 đều đủ mạnh. Khác nhau ở bài toán phân phối khoá: đối xứng nhanh nhưng hai bên phải chia sẻ bí mật; bất đối xứng cho phép công khai public key. TLS kết hợp cả hai: trao đổi khoá bất đối xứng, mã hoá dữ liệu đối xứng.

## Mẹo trả lời / Câu hỏi nối tiếp

- Nối tiếp: "Hash có phải mã hoá một chiều không?" → không nên gọi vậy; hash không có khoá và không giải mã được.
- Ý ghi điểm: hash thuần (không có khoá) không chứng minh nguồn gốc — kẻ tấn công sửa dữ liệu rồi tính lại hash; cần HMAC hoặc chữ ký.
- Nhắc rủi ro thực tế lớn nhất là quản lý khoá (KMS, rotation), không phải độ mạnh thuật toán.
- **Hiểu lầm thường gặp:** "JWT được mã hoá nên an toàn để chứa thông tin nhạy cảm" — Base64 không phải mã hoá.
