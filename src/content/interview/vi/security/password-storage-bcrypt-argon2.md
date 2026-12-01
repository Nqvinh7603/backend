---
title: "Lưu mật khẩu thế nào cho đúng? Vì sao không dùng SHA-256 hay mã hoá?"
level: junior
access: free
order: 130
subtopic: foundations
tags: [password, hashing, bcrypt, argon2]
posts: [luu-mat-khau-va-ma-hoa-du-lieu-ca-nhan]
related: [encoding-hashing-encryption-signing, aes-gcm-encrypt-pii-column]
quiz:
  question: "Hệ thống lưu mật khẩu bằng SHA-256 với salt riêng cho mỗi user. Điểm yếu còn lại là gì?"
  options:
    - "SHA-256 quá nhanh, GPU thử được hàng tỉ lần mỗi giây"
    - "Salt làm lộ mật khẩu khi DB bị dump"
    - "Có salt thì giải mã ngược được SHA-256"
    - "Không còn điểm yếu, salt đã đủ chống brute force"
  answer: 0
  why: "Salt chống rainbow table nhưng không làm việc đoán chậm đi. Cần hàm chậm, memory-hard như Argon2id hoặc bcrypt; hash là một chiều nên không có chuyện giải mã ngược."
---

## Trả lời ngắn

Dùng **hàm băm mật khẩu chậm** có **salt** và **tham số chi phí**: **Argon2id** mặc định, **bcrypt** vẫn ổn, **PBKDF2** khi cần FIPS. **SHA-256/MD5** quá nhanh (GPU thử hàng tỉ lần mỗi giây), còn **mã hoá** là sai mô hình vì không bao giờ cần đọc lại mật khẩu.

```mermaid
flowchart TD
  P["Mật khẩu người dùng"] --> H["Argon2id<br/>salt riêng, m, t, p"]
  H --> S["Lưu hash + salt<br/>trong DB"]
  L["Lần đăng nhập sau"] --> V["matches: băm lại, so"]
  S --> V
  V -->|"hash cũ"| U["upgradeEncoding: băm lại"]
```

**3 ý phải nói:**

1. Thuật toán **chậm và memory-hard**: Argon2id (OWASP gợi ý m=19 MiB, t=2, p=1); bcrypt cost 10–12, **giới hạn 72 byte**.
2. **Salt riêng mỗi mật khẩu** (chống rainbow table); **pepper** để ngoài DB.
3. **`DelegatingPasswordEncoder`** ghi tiền tố `{id}` để đổi thuật toán dần khi user đăng nhập lại.

## 1. Salt và pepper là gì?

- **Salt**: giá trị ngẫu nhiên riêng cho từng mật khẩu, **không cần bí mật**, lưu cạnh hash (bcrypt/Argon2 nhúng sẵn vào chuỗi kết quả). Cùng mật khẩu ra hash khác nhau → rainbow table vô dụng, phải brute force từng user.
- **Pepper**: secret chung, **không lưu trong DB** (để ở KMS/vault), thêm một lớp nếu chỉ lộ DB.

## 2. Chọn thuật toán nào?

| Thuật toán | Ghi chú |
|---|---|
| Argon2id | Memory-hard (tốn RAM), chống GPU/ASIC; OWASP gợi ý m=19 MiB, t=2, p=1 |
| bcrypt | Cost 10–12, chưa lỗi thời; giới hạn 72 byte input |
| scrypt | Memory-hard, ít phổ biến trong Java |
| PBKDF2-HMAC-SHA256 | Cần ≥ 600.000 vòng; dùng khi bắt buộc FIPS |

Chỉnh cost sao cho một lần verify mất khoảng **100–500 ms** trên phần cứng production.

## 3. Viết trong Spring Security thế nào?

```java
PasswordEncoder encoder = PasswordEncoderFactories.createDelegatingPasswordEncoder();
String hash = encoder.encode(raw);          // "{bcrypt}$2a$10$..."
boolean ok = encoder.matches(raw, hash);
if (ok && encoder.upgradeEncoding(hash)) { /* rehash bằng thuật toán mới */ }
```

`DelegatingPasswordEncoder` lưu prefix `{id}` nên **đổi thuật toán mà không phá dữ liệu cũ**.

## 4. Hệ đang lưu MD5 không salt thì nâng cấp sao?

1. **Bọc ngay** hash cũ cho toàn bảng: `argon2(md5(password))`, đánh dấu loại hash. Không đợi user đăng nhập.
2. User đăng nhập thành công: rehash thẳng sang `argon2(password)`.
3. Cân nhắc ép reset mật khẩu cho tài khoản không hoạt động.

## Câu hỏi nối tiếp

- **Salt có cần bí mật?** Không; chỉ cần duy nhất và ngẫu nhiên.
- **Hash chậm có rủi ro gì?** Login tốn CPU, nên rate limit endpoint login để không thành vector DoS.
- **Còn gì ngoài hash?** So sánh constant-time (encoder đã lo), MFA, kiểm mật khẩu đã lộ để chống credential stuffing.
- **Bẫy:** "SHA-256 + salt là đủ." Salt chặn rainbow table nhưng không làm brute force chậm đi.
