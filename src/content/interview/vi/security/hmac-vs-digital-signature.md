---
title: "HMAC khác hash thường và chữ ký số thế nào, và vì sao đã có HTTPS vẫn cần ký request?"
level: mid
access: free
order: 140
tags: [hmac, digital-signature, tls]
posts: [ma-hoa-hash-va-chu-ky-so]
related: [encoding-hashing-encryption-signing, webhook-replay-protection-secret-rotation]
---

## Trả lời ngắn

Hash thường ai cũng tính được, nên không chứng minh nguồn gốc. HMAC trộn một secret chung vào hash: chỉ bên có secret mới tạo và kiểm được. Chữ ký số dùng private key để ký, public key để kiểm — bên kiểm không thể giả mạo chữ ký và có tính chống chối bỏ. HTTPS chỉ bảo vệ đường truyền giữa hai đầu TLS; ký request bảo vệ chính thông điệp, qua mọi proxy, queue và log.

## Giải thích sâu

### Vì sao không `sha256(secret + message)`?

SHA-256 dùng cấu trúc Merkle–Damgård nên bị **length extension attack**: biết `sha256(secret + m)` và độ dài, kẻ tấn công tính được hash của `secret + m + padding + thêm_gì_đó` mà không cần secret. HMAC (`H((K ⊕ opad) ‖ H((K ⊕ ipad) ‖ m))`) miễn nhiễm. Luôn so sánh bằng `MessageDigest.isEqual` (constant-time).

```java
Mac mac = Mac.getInstance("HmacSHA256");
mac.init(new SecretKeySpec(secret, "HmacSHA256"));
byte[] sig = mac.doFinal((timestamp + "." + body).getBytes(UTF_8));
boolean ok = MessageDigest.isEqual(sig, HexFormat.of().parseHex(headerSig));
```

### HMAC hay chữ ký số?

| | HMAC | Chữ ký số (ECDSA/Ed25519/RSA) |
|---|---|---|
| Khoá | Một secret chia sẻ | Cặp private/public |
| Ai kiểm được | Chỉ bên có secret | Bất kỳ ai có public key |
| Chống chối bỏ | Không | Có |
| Tốc độ | Rất nhanh | Chậm hơn |
| Dùng khi | Webhook 1–1, HS256 nội bộ | JWT nhiều consumer (RS256/ES256 + JWKS), ký tài liệu, phát hành phần mềm |

### TLS bảo vệ và không bảo vệ gì

Bảo vệ: bí mật, toàn vẹn trên đường truyền, xác thực server (và client nếu mTLS). Không bảo vệ: dữ liệu sau khi TLS kết thúc ở load balancer/gateway, nội dung trong queue hay log, replay ở tầng ứng dụng, endpoint bị lộ hay secret bị lộ. Với thanh toán, HMAC trên body + timestamp chứng minh đúng đối tác gửi đúng nội dung đó, kể cả khi đi qua nhiều hop.

## Mẹo trả lời / Câu hỏi nối tiếp

- Nối tiếp: "Ký trên JSON đã parse được không?" → không; ký trên raw body bytes, vì serialize lại có thể đổi thứ tự field, khoảng trắng.
- Ý ghi điểm: nêu length extension và constant-time compare — hai chi tiết hay bị bỏ sót.
- Nhắc mTLS là lựa chọn bổ sung cho B2B: xác thực ở tầng kết nối, còn HMAC/chữ ký ở tầng thông điệp.
- **Hiểu lầm thường gặp:** "Đã HTTPS thì không cần ký" — TLS kết thúc ở proxy và không chống replay.
