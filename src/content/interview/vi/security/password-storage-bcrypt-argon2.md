---
title: "Lưu mật khẩu thế nào cho đúng? Vì sao không dùng SHA-256 hay mã hoá?"
level: junior
access: pro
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
  why: "Salt chống rainbow table nhưng không làm việc đoán chậm đi. Cần hàm chậm như bcrypt, tốt hơn là memory-hard như Argon2id; hash là một chiều nên không có chuyện giải mã ngược."
  wrong:
    - "Salt không phải bí mật, nó vốn được lưu cạnh hash. Biết salt không giúp suy ra mật khẩu."
    - "Hash là một chiều, có salt hay không cũng vậy. Kẻ tấn công chỉ có thể đoán rồi so."
    - "Salt chỉ chặn bảng tính sẵn và việc dò nhiều user cùng lúc. Từng mật khẩu vẫn bị thử với tốc độ tối đa."
---

## Trả lời ngắn

Dùng hàm băm chậm có salt: ưu tiên Argon2id, bcrypt vẫn ổn. SHA-256 quá nhanh nên dễ bị đoán thử. Mã hoá thì giải ngược được, mà mật khẩu không cần đọc lại.

```mermaid
flowchart TD
  P["Mật khẩu người dùng"] --> H["Argon2id<br/>salt riêng, m, t, p"]
  H --> S["Lưu hash + salt<br/>trong DB"]
  L["Lần đăng nhập sau"] --> V["matches: băm lại, so"]
  S --> V
  V -->|"hash cũ"| U["upgradeEncoding: băm lại"]
```

**3 ý phải nói:**

1. Mỗi mật khẩu một salt riêng.
2. Hàm chậm làm việc đoán thử đắt.
3. `DelegatingPasswordEncoder` để đổi thuật toán dần.

## 1. SHA-256 cho phép thử hết mật khẩu 8 chữ thường

Giả sử bảng `users` bị lộ. Mật khẩu gồm 8 chữ cái thường có 26⁸, khoảng 209 tỉ khả năng. GPU tính SHA-256 hàng tỉ lần mỗi giây; chỉ tính 1 tỉ thì 209 giây là thử hết.

Nếu mỗi lần băm mất 0,1 giây, thử tuần tự cần hơn 660 năm. Argon2id còn tốn nhiều RAM nên GPU khó thử song song.

## 2. Salt nằm cạnh hash, pepper nằm ngoài DB

Salt là chuỗi ngẫu nhiên riêng cho từng mật khẩu. Nhờ nó, hai user cùng đặt `123456` vẫn có hash khác nhau và bảng tính sẵn (rainbow table) không dùng được. Salt không cần giữ kín.

Pepper là một bí mật dùng chung, cất trong secret manager. Kẻ chỉ lấy được DB sẽ thiếu pepper nên không đoán thử được. Salt là bắt buộc, pepper là lớp thêm.

## 3. Đổi thuật toán dần bằng `DelegatingPasswordEncoder`

```java
PasswordEncoder encoder = PasswordEncoderFactories.createDelegatingPasswordEncoder();
String stored = encoder.encode(raw);       // "{bcrypt}$2a$10$..."
encoder.matches(raw, stored);              // tiền tố {id} cho biết thuật toán
```

Factory này mặc định băm bằng bcrypt. Muốn dùng Argon2id thì tự tạo `DelegatingPasswordEncoder` với Argon2 làm encoder chính. Hash `{bcrypt}` cũ vẫn đăng nhập được, và `upgradeEncoding` báo hash nào cần băm lại.

## Câu hỏi nối tiếp

- **Hệ đang lưu MD5 thì nâng cấp sao?** Khi user đăng nhập đúng, băm lại bằng Argon2id và lưu đè.
- **bcrypt có giới hạn gì?** Chỉ dùng 72 byte đầu của mật khẩu.
- **Tham số bao nhiêu?** OWASP: Argon2id tối thiểu 19 MiB, 2 vòng, 1 luồng; bcrypt cost từ 10. Tăng dần theo phần cứng.
- **Bẫy:** Thêm salt vào SHA-256 rồi dừng ở đó. Kẻ có DB cũng có salt, và vẫn thử hàng tỉ lần mỗi giây.
