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

Dùng **password hash chậm** có **salt**: **Argon2id** mặc định, **bcrypt** vẫn ổn. **SHA-256** quá nhanh; **mã hoá** cũng sai vì không bao giờ cần đọc lại mật khẩu.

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

## 1. Vì sao phải chậm?

Giống khoá số: khoá mở trong một phần nghìn giây thì trộm thử được cả triệu mã; khoá mở mất vài giây mỗi lần thì đoán thử gần như vô vọng. GPU tính SHA-256 hàng tỉ lần mỗi giây, Argon2id thì chậm và tốn RAM.

## 2. Salt và pepper là gì?

| | Là gì | Chống |
|---|---|---|
| Salt | chuỗi ngẫu nhiên riêng mỗi user, lưu cạnh hash | bảng tra sẵn (rainbow table), hai user cùng mật khẩu ra cùng hash |
| Pepper | bí mật chung, để ngoài DB | lộ DB mà không lộ pepper thì khó đoán |

## 3. Viết trong Spring Security thế nào?

```java
PasswordEncoder encoder = PasswordEncoderFactories.createDelegatingPasswordEncoder();
String stored = encoder.encode(raw);       // "{bcrypt}$2a$10$..."
encoder.matches(raw, stored);              // tiền tố {id} cho biết thuật toán
```

## Câu hỏi nối tiếp

- **Hệ đang lưu MD5 thì nâng cấp sao?** Khi user đăng nhập đúng, hash lại bằng Argon2id và lưu đè.
- **bcrypt có giới hạn gì?** Chỉ dùng 72 byte đầu của mật khẩu.
- **Tham số bao nhiêu?** OWASP: Argon2id tối thiểu 19 MiB, 2 vòng, 1 luồng; bcrypt cost từ 10. Tăng dần theo phần cứng.
- **Bẫy:** "SHA-256 có salt là đủ." Salt không làm việc đoán chậm đi; cần hàm chậm.
