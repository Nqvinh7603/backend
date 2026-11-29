---
title: "HMAC khác hash thường và chữ ký số thế nào, và vì sao đã có HTTPS vẫn cần ký request?"
level: mid
access: free
order: 140
subtopic: foundations
tags: [hmac, digital-signature, tls]
posts: [ma-hoa-hash-va-chu-ky-so]
related: [encoding-hashing-encryption-signing, webhook-replay-protection-secret-rotation]
---

## Trả lời ngắn

**Hash thường** ai cũng tính được, nên **không chứng minh nguồn gốc**. **HMAC** trộn một **secret chung** vào hash: chỉ bên có secret mới tạo và kiểm được. **Chữ ký số** dùng **private key để ký, public key để kiểm**: bên kiểm không giả mạo được và có **chống chối bỏ**. **HTTPS chỉ bảo vệ đường truyền** giữa hai đầu TLS; ký request bảo vệ **chính thông điệp**, qua mọi proxy, queue và log.

## 1. Sao không `sha256(secret + message)`?

SHA-256 dùng cấu trúc Merkle–Damgård nên bị **length extension attack**: biết `sha256(secret + m)` và độ dài, kẻ tấn công tính được hash của `secret + m + padding + thêm_gì_đó` mà **không cần secret**. HMAC miễn nhiễm. So sánh luôn **constant-time**:

```java
Mac mac = Mac.getInstance("HmacSHA256");
mac.init(new SecretKeySpec(secret, "HmacSHA256"));
byte[] sig = mac.doFinal((timestamp + "." + body).getBytes(UTF_8));
boolean ok = MessageDigest.isEqual(sig, HexFormat.of().parseHex(headerSig));   // không dùng equals
```

## 2. HMAC hay chữ ký số?

| Tiêu chí | HMAC | Chữ ký số (ECDSA/Ed25519/RSA) |
|---|---|---|
| Khoá | Một secret chia sẻ | Cặp private/public |
| Ai kiểm được | Chỉ bên có secret | Ai có public key |
| Chống chối bỏ | Không | Có |
| Tốc độ | Rất nhanh | Chậm hơn |
| Dùng khi | Webhook 1–1, HS256 nội bộ | JWT nhiều consumer (RS256/ES256 + JWKS), ký tài liệu, phát hành phần mềm |

## 3. Đã HTTPS sao vẫn ký?

- **TLS bảo vệ**: bí mật, toàn vẹn trên đường truyền, xác thực server (và client nếu mTLS).
- **TLS không bảo vệ**: dữ liệu sau khi TLS kết thúc ở LB/gateway, nội dung trong queue hay log, **replay** ở tầng ứng dụng, secret bị lộ.

Với thanh toán, HMAC trên body + timestamp chứng minh **đúng đối tác gửi đúng nội dung đó**, kể cả khi đi qua nhiều hop.

## Tóm tắt

- Hash thường không chứng minh nguồn gốc.
- HMAC: secret chung; chữ ký số: private/public, chống chối bỏ.
- Không tự chế `sha256(secret + m)`; so sánh constant-time.
- TLS bảo vệ đường truyền; chữ ký bảo vệ thông điệp.

## Câu hỏi nối tiếp

- **Ký trên JSON đã parse được không?** Không; ký trên **raw body bytes**, vì serialize lại có thể đổi thứ tự field, khoảng trắng.
- **mTLS thay được chữ ký không?** Bổ sung cho nhau: mTLS xác thực ở tầng kết nối, HMAC/chữ ký ở tầng thông điệp.
- **Chống replay thế nào?** Đưa timestamp (và id sự kiện) vào phần được ký, từ chối thông điệp cũ.
- **Bẫy:** "Đã HTTPS thì không cần ký." TLS kết thúc ở proxy và không chống replay.
