---
title: "Cấu hình SecurityFilterChain thế nào để mở endpoint public và khoá phần còn lại?"
level: junior
access: pro
order: 410
subtopic: spring-security-oauth
tags: [spring-security, securityfilterchain, authorization]
posts: [spring-security-rest-jwt-resource-server]
related: [authentication-vs-authorization-401-403, spring-security-filter-chain-jwt-filter, protect-endpoints-server-side-roles]
quiz:
  question: "Rule khai báo theo thứ tự: `requestMatchers(\"/api/**\").permitAll()`, rồi `requestMatchers(\"/api/admin/**\").hasRole(\"ADMIN\")`. Người chưa đăng nhập gọi `/api/admin/users` thì sao?"
  options:
    - "Bị chặn: rule cụ thể hơn luôn thắng"
    - "Vào được: rule khớp đầu tiên là `permitAll()`"
    - "Bị chặn: `hasRole` luôn được xét trước `permitAll`"
    - "App lỗi lúc khởi động vì hai rule chồng nhau"
  answer: 1
  why: "Spring Security xét rule theo đúng thứ tự khai báo và chỉ áp rule khớp đầu tiên. `/api/**` khớp trước nên request được cho qua, rule admin phía sau không bao giờ được xét."
  wrong:
    - "Không có chuyện rule cụ thể hơn thắng. Thứ tự khai báo mới quyết định."
    - "Loại rule không tạo ra thứ tự ưu tiên; chỉ vị trí khai báo mới tạo."
    - "Hai pattern chồng nhau là hợp lệ. Lỗi ở đây là lỗi thứ tự, không phải lỗi khởi động."
---

## Trả lời ngắn

Khai báo một bean `SecurityFilterChain`. Trong `authorizeHttpRequests`, mỗi `requestMatchers(...)` là một rule. Rule được xét theo thứ tự và **rule khớp đầu tiên thắng**, nên `anyRequest()` luôn đặt cuối.

| Rule | Ý nghĩa |
|---|---|
| `permitAll()` | Ai cũng vào được |
| `authenticated()` | Phải đăng nhập |
| `hasRole("ADMIN")` | Cần authority `ROLE_ADMIN` |
| `denyAll()` | Chặn hết |

**3 ý phải nói:**

1. Rule cụ thể đặt trước, rule rộng đặt sau.
2. Kết thúc bằng `anyRequest()`.
3. `hasRole` tự thêm tiền tố `ROLE_`.

## 1. Code trông thế nào?

```java
@Bean
SecurityFilterChain api(HttpSecurity http) throws Exception {
    http.authorizeHttpRequests(auth -> auth
        .requestMatchers("/login", "/signup").permitAll()
        .requestMatchers("/admin/**").hasRole("ADMIN")
        .anyRequest().authenticated());
    return http.build();
}
```

## 2. `hasRole` khác `hasAuthority` ra sao?

`hasRole("ADMIN")` là cách viết tắt của `hasAuthority("ROLE_ADMIN")`. Dùng `hasAuthority` cho quyền chi tiết như `order:read`.

## 3. Vì sao phải có `anyRequest()` ở cuối?

Endpoint mới thêm mà quên viết rule vẫn bị khoá. Danh sách rule trở thành một allow list.

## Câu hỏi nối tiếp

- **Không cấu hình gì thì sao?** Mặc định Spring Security bắt mọi request phải đăng nhập.
- **401 khác 403 thế nào?** 401: chưa đăng nhập. 403: đã đăng nhập nhưng thiếu quyền.
- **Bẫy:** đặt `/api/**` `permitAll()` trước `/api/admin/**`. Rule đầu khớp trước nên trang admin mở cho mọi người.
