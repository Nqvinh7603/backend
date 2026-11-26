---
title: "Mã hoá một cột PII như số CCCD bằng AES trong Java cần chú ý gì?"
level: mid
access: pro
order: 150
tags: [encryption, aes-gcm, pii, kms]
posts: [luu-mat-khau-va-ma-hoa-du-lieu-ca-nhan]
related: [searchable-encrypted-pii-blind-index, webhook-replay-protection-secret-rotation, password-storage-bcrypt-argon2]
---

## Trả lời ngắn

Dùng `AES/GCM/NoPadding` (AEAD: vừa bí mật vừa chống sửa), nonce 12 byte ngẫu nhiên mới cho mỗi lần mã hoá, lưu nonce cạnh ciphertext, và dùng AAD gắn ciphertext với ngữ cảnh (bảng, cột, ID dòng). Khoá không nằm trong code hay `application.yml` mà trong KMS/Vault theo mô hình envelope encryption. Không bao giờ dùng `Cipher.getInstance("AES")` vì mặc định là ECB.

## Giải thích sâu

```java
byte[] nonce = new byte[12]; secureRandom.nextBytes(nonce);
Cipher c = Cipher.getInstance("AES/GCM/NoPadding");
c.init(Cipher.ENCRYPT_MODE, dataKey, new GCMParameterSpec(128, nonce));
c.updateAAD(("customer.national_id:" + customerId).getBytes(UTF_8));
byte[] ct = c.doFinal(plain.getBytes(UTF_8));
// lưu: version(1B) | keyId | nonce(12B) | ct+tag  vào cột BYTEA/VARBINARY
```

### Các điểm cần chú ý

- **ECB** mã hoá cùng block ra cùng kết quả → lộ mẫu dữ liệu. CBC thiếu toàn vẹn, dễ bị padding oracle.
- **AAD** chặn việc copy ciphertext từ dòng của user A sang dòng user B — giải mã sẽ fail vì AAD khác.
- **Envelope encryption**: KMS giữ master key (KEK), ứng dụng dùng data key (DEK) đã được KEK mã hoá; cache DEK trong bộ nhớ có TTL. Lưu `keyId`/version trong ciphertext để xoay khoá.
- **Lưu nhị phân** (hoặc Base64) và đủ dài; một cột đã mã hoá không index, không `LIKE`, không sắp xếp được — cần blind index nếu phải tìm.
- Tích hợp JPA bằng `AttributeConverter`, nhưng đừng để ciphertext lẫn plaintext trong log, toString, cache.

### Lặp nonce trong GCM

Cùng khoá + cùng nonce cho hai thông điệp → XOR hai ciphertext ra XOR hai plaintext, và kẻ tấn công khôi phục được khoá xác thực GHASH, giả mạo được ciphertext. Tránh: nonce ngẫu nhiên 96 bit và giới hạn khoảng 2³² lần mã hoá cho mỗi khoá (rồi xoay), hoặc dùng AES-GCM-SIV chịu được lặp nonce.

## Mẹo trả lời / Câu hỏi nối tiếp

- Nối tiếp: "Sao không dùng TDE của database?" → TDE chỉ chống lộ đĩa/backup; ai có quyền query vẫn đọc plaintext. Mã hoá tầng ứng dụng chống cả DBA và SQL injection.
- Ý ghi điểm: nhắc data minimization — không lưu được thì không phải mã hoá; xem xét tokenization.
- Nhắc kiểm soát quyền gọi KMS decrypt và audit log mỗi lần giải mã.
- **Hiểu lầm thường gặp:** "Mã hoá xong là xong" — rủi ro thật nằm ở quản lý khoá và nơi plaintext rò ra (log, lỗi, cache).
