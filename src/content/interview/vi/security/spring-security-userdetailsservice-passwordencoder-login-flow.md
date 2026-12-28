---
title: "UserDetailsService và PasswordEncoder làm gì khi đăng nhập bằng username và password?"
level: junior
access: pro
order: 420
subtopic: spring-security-oauth
tags: [spring-security, userdetailsservice, passwordencoder]
posts: [spring-security-rest-jwt-resource-server]
related: [password-storage-bcrypt-argon2, spring-security-securityfilterchain-config-request-matchers, session-vs-jwt-authentication]
quiz:
  question: "Khi đăng nhập, `PasswordEncoder` kiểm password người dùng gõ bằng cách nào?"
  options:
    - "Giải mã hash trong DB về password gốc rồi so hai chuỗi"
    - "So thẳng password gõ vào với cột password trong DB"
    - "Gửi password sang `UserDetailsService` để service tự so"
    - "Hash password gõ vào theo salt của hash đã lưu rồi so hai hash"
  answer: 3
  why: "Hash password là một chiều, không giải mã được. `matches(raw, encoded)` hash lại password gõ vào với đúng salt nằm trong hash đã lưu, rồi so kết quả."
  wrong:
    - "Hash một chiều không giải mã được; đó chính là lý do dùng nó để lưu password."
    - "So thẳng chỉ đúng khi DB lưu password dạng rõ, điều không bao giờ được làm."
    - "`UserDetailsService` chỉ tải user theo username; nó không kiểm password."
---

## Trả lời ngắn

`UserDetailsService` tìm user theo username, `PasswordEncoder` so password gõ vào với hash đã lưu. `DaoAuthenticationProvider` gọi lần lượt cả hai.

| Thành phần | Việc |
|---|---|
| `UserDetailsService` | Tìm user theo username |
| `PasswordEncoder` | So password với hash |
| `DaoAuthenticationProvider` | Gọi hai cái trên |

**3 ý phải nói:**

1. `UserDetailsService` chỉ tải user, không kiểm password.
2. Password lưu dạng hash, không lưu dạng rõ.
3. Bạn viết hai bean, Spring lo phần còn lại.

## 1. Bốn bước Spring Security kiểm đăng nhập bằng mật khẩu

Lan gõ email, password rồi bấm Đăng nhập. Phía server chạy bốn bước:

1. Filter gói hai giá trị đó thành `UsernamePasswordAuthenticationToken`.
2. `DaoAuthenticationProvider` gọi `loadUserByUsername` để lấy user kèm hash.
3. `PasswordEncoder.matches` hash lại password vừa gõ bằng salt nằm sẵn trong hash đã lưu, rồi so hai hash.
4. Khớp thì `Authentication` được đặt vào `SecurityContextHolder`, code phía sau đọc ở đó để biết ai đang gọi.

Sai password hay email không tồn tại, Spring mặc định đều báo `BadCredentialsException`, để người dò không biết email nào có thật.

## 2. Khai báo bean `UserDetailsService` và `PasswordEncoder`

```java
@Bean
UserDetailsService users(UserRepository repo) {
    return username -> repo.findByEmail(username)
        .map(u -> User.withUsername(u.getEmail())
            .password(u.getPasswordHash())
            .roles(u.getRole())
            .build())
        .orElseThrow(() -> new UsernameNotFoundException(username));
}

@Bean
PasswordEncoder passwordEncoder() {
    return new BCryptPasswordEncoder();
}
```

Bean đầu chỉ dịch bảng user của bạn sang `UserDetails` mà Spring hiểu, nên trong đó không có dòng nào so password. `.roles("ADMIN")` tự thêm tiền tố thành `ROLE_ADMIN`. Nếu cột role đã ghi sẵn `ROLE_ADMIN` thì dùng `.authorities(...)`, vì `.roles` sẽ ném exception.

## Câu hỏi nối tiếp

- **`UserDetails` chứa gì?** Username, password đã hash và danh sách authority.
- **Lúc đăng ký làm gì?** Gọi `passwordEncoder.encode(raw)` rồi mới lưu.
- **Bẫy:** Tự viết `encode(raw).equals(hash)` thì gõ đúng password vẫn trượt, vì BCrypt sinh salt mới mỗi lần `encode`. Phải gọi `matches`.
