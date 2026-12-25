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

`UserDetailsService` tải user theo username. `PasswordEncoder` so password gõ vào với hash đã lưu. `DaoAuthenticationProvider` gọi cả hai; đúng thì `Authentication` được đặt vào `SecurityContextHolder`.

| Thành phần | Việc |
|---|---|
| `UserDetailsService` | Tìm user theo username |
| `PasswordEncoder` | So password với hash |
| `DaoAuthenticationProvider` | Gọi hai cái trên |

**3 ý phải nói:**

1. `UserDetailsService` chỉ tải user, không kiểm password.
2. Password lưu dạng hash, không lưu dạng rõ.
3. Bạn viết hai bean, Spring lo phần còn lại.

## 1. Luồng đăng nhập đi thế nào?

1. Filter đọc username và password, tạo `UsernamePasswordAuthenticationToken`.
2. `DaoAuthenticationProvider` gọi `loadUserByUsername`.
3. `PasswordEncoder.matches` so password với hash.
4. Đúng: `Authentication` vào `SecurityContextHolder`.

## 2. Code trông thế nào?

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

## Câu hỏi nối tiếp

- **`UserDetails` chứa gì?** Username, password đã hash và danh sách authority.
- **Lúc đăng ký làm gì?** Gọi `passwordEncoder.encode(raw)` rồi mới lưu.
- **Bẫy:** "`PasswordEncoder` giải mã hash để so." Hash là một chiều; `matches()` hash lại password gõ vào rồi so.
