---
title: "@PreAuthorize dùng thế nào? Khác gì phân quyền theo URL trong SecurityFilterChain?"
level: mid
access: pro
order: 450
subtopic: spring-security-oauth
tags: [spring-security, method-security, preauthorize]
posts: [phan-quyen-rbac-sso-va-oauth2]
related: [spring-security-securityfilterchain-config-request-matchers, rbac-abac-permission-checks, spring-aop-aspect-not-triggered-self-invocation-private]
quiz:
  question: "Đã gắn `@PreAuthorize(\"hasRole('ADMIN')\")` lên method của service trong app Spring Boot, nhưng user thường vẫn gọi được. Nguyên nhân hay gặp nhất?"
  options:
    - "Chưa có `@EnableMethodSecurity` trên một class cấu hình"
    - "`@PreAuthorize` chỉ chạy trên controller"
    - "Phải viết `hasRole('ROLE_ADMIN')` mới đúng"
    - "`@PreAuthorize` chỉ có tác dụng với request GET"
  answer: 0
  why: "Spring Boot không tự bật phân quyền ở mức method. Phải thêm `@EnableMethodSecurity` lên một class `@Configuration` thì `@PreAuthorize` mới được xét."
  wrong:
    - "`@PreAuthorize` chạy trên method của mọi Spring bean, không riêng controller."
    - "`hasRole` tự thêm tiền tố `ROLE_`, nên `hasRole('ADMIN')` đã đúng."
    - "Method security không biết HTTP method; nó chặn lời gọi method Java."
---

## Trả lời ngắn

`@PreAuthorize` kiểm quyền ngay trên method bằng một biểu thức, trước khi method chạy. Bật bằng `@EnableMethodSecurity`. Rule URL chặn theo đường dẫn; `@PreAuthorize` chặn theo nghiệp vụ và đọc được cả tham số.

| | Rule URL | `@PreAuthorize` |
|---|---|---|
| Đặt ở | `SecurityFilterChain` | Method của bean |
| Dựa trên | Path, HTTP method | Role, tham số |
| Hợp cho | Chặn thô | Rule nghiệp vụ |

**3 ý phải nói:**

1. Phải bật `@EnableMethodSecurity`.
2. Biểu thức đọc được tham số: `#id`.
3. Bị từ chối: `AccessDeniedException`, trả 403.

## 1. Code trông thế nào?

```java
@Configuration
@EnableMethodSecurity
class MethodSecurityConfig { }

@Service
class AccountService {
    @PreAuthorize("hasRole('ADMIN')")
    public void close(Long id) { }

    @PreAuthorize("#username == authentication.name")
    public Account find(String username) { }
}
```

## 2. `@PostAuthorize` dùng khi nào?

Khi phải đọc kết quả mới biết có quyền hay không:

```java
@PostAuthorize("returnObject.owner == authentication.name")
public Account read(Long id) { }
```

Method vẫn chạy xong rồi mới bị chặn, nên chỉ hợp cho thao tác đọc.

## 3. Nên dùng cái nào?

Cả hai. Rule URL chặn sớm ở filter. `@PreAuthorize` bảo vệ service kể cả khi được gọi từ job hay consumer, không qua HTTP.

## Câu hỏi nối tiếp

- **Bật sẵn những gì?** `@PreAuthorize`, `@PostAuthorize`, `@PreFilter`, `@PostFilter`.
- **`hasRole` hay `hasAuthority`?** `hasRole('ADMIN')` kiểm authority `ROLE_ADMIN`; `hasAuthority` kiểm đúng chuỗi bạn ghi.
- **Bẫy:** method security chạy bằng Spring AOP. Gọi `this.close(id)` trong cùng class thì không có kiểm quyền nào.
