---
title: "Lưu mật khẩu thế nào cho đúng? Vì sao không dùng SHA-256 hay mã hoá?"
level: junior
access: free
order: 30
tags: [password, hashing, bcrypt, argon2]
posts: [luu-mat-khau-va-ma-hoa-du-lieu-ca-nhan]
related: [encoding-hashing-encryption-signing, aes-gcm-encrypt-pii-column]
---

## Trả lời ngắn

Dùng hàm băm mật khẩu chậm, có salt và tham số chi phí: Argon2id là lựa chọn mặc định hiện nay, bcrypt vẫn chấp nhận được, PBKDF2 khi cần FIPS. Không dùng SHA-256/MD5 vì chúng quá nhanh — GPU thử hàng tỉ lần mỗi giây. Không mã hoá vì hệ thống không bao giờ cần đọc lại mật khẩu, và khoá giải mã thì luôn nằm đâu đó trên server.

## Giải thích sâu

### Salt và pepper

- **Salt**: giá trị ngẫu nhiên riêng cho từng mật khẩu, không cần bí mật, lưu cạnh hash (bcrypt/Argon2 nhúng sẵn vào chuỗi kết quả). Làm cùng mật khẩu ra hash khác nhau → rainbow table vô dụng, phải brute force từng user.
- **Pepper**: secret chung, không lưu trong DB (để ở KMS/vault), thêm một lớp nếu chỉ lộ DB.

### Chọn thuật toán

| Thuật toán | Ghi chú |
|---|---|
| Argon2id | Memory-hard, chống GPU/ASIC; ví dụ m=19 MiB, t=2, p=1 (OWASP) |
| bcrypt | Cost 10–12, chưa lỗi thời; giới hạn 72 byte input |
| scrypt | Memory-hard, ít phổ biến trong Java |
| PBKDF2-HMAC-SHA256 | Cần ≥ 600.000 vòng; dùng khi bắt buộc FIPS |

Chỉnh cost sao cho một lần verify mất khoảng 100–500 ms trên phần cứng production.

```java
PasswordEncoder encoder = PasswordEncoderFactories.createDelegatingPasswordEncoder();
String hash = encoder.encode(raw);          // "{bcrypt}$2a$10$..."
boolean ok = encoder.matches(raw, hash);
if (ok && encoder.upgradeEncoding(hash)) { /* rehash bằng thuật toán mới */ }
```

`DelegatingPasswordEncoder` lưu prefix `{id}` nên đổi thuật toán mà không phá dữ liệu cũ.

### Nâng cấp hệ đang lưu MD5 không salt

Không đợi user đăng nhập mới sửa: bọc ngay hash cũ, `argon2(md5(password))`, cho toàn bộ bảng, đánh dấu loại hash. Khi user đăng nhập thành công, rehash thẳng sang `argon2(password)`. Sau đó cân nhắc ép reset mật khẩu cho tài khoản không hoạt động.

## Mẹo trả lời / Câu hỏi nối tiếp

- Nối tiếp: "Salt có cần bí mật không?" → không; nó chỉ cần duy nhất và ngẫu nhiên.
- Ý ghi điểm: hash chậm làm login tốn CPU → cần rate limit endpoint login để không thành vector DoS.
- Nhắc so sánh hash bằng hàm constant-time (encoder đã lo) và chống credential stuffing bằng MFA, kiểm mật khẩu đã lộ.
- **Hiểu lầm thường gặp:** "SHA-256 + salt là đủ" — salt chặn rainbow table nhưng không làm brute force chậm đi.
