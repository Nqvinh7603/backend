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

`@PreAuthorize` kiểm một biểu thức quyền trước khi method chạy, đọc được cả tham số. Rule URL chỉ nhìn đường dẫn và HTTP method.

| | Rule URL | `@PreAuthorize` |
|---|---|---|
| Đặt ở | `SecurityFilterChain` | Method của bean |
| Dựa trên | Path, HTTP method | Role, tham số |
| Hợp cho | Chặn thô | Rule nghiệp vụ |

**3 ý phải nói:**

1. Phải bật `@EnableMethodSecurity`.
2. Biểu thức đọc được tham số: `#id`.
3. Bị từ chối: `AccessDeniedException`, trả 403.

## 1. `@PreAuthorize` so tham số với người đang đăng nhập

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

`nam` gọi `find("lan")`. `nam` đã đăng nhập nên qua được rule URL. Tới `find`, Spring so `#username` là `lan` với người đang đăng nhập là `nam`, thấy lệch thì ném `AccessDeniedException`, thân method không chạy.

Bỏ `@EnableMethodSecurity` đi thì code vẫn biên dịch, app vẫn chạy, nhưng hai annotation kia không kiểm gì cả.

## 2. `@PostAuthorize` kiểm chủ sở hữu sau khi đọc bản ghi

Với `read(id)`, chủ tài khoản nằm trong bản ghi, nên phải kiểm sau khi có kết quả:

```java
@PostAuthorize("returnObject.owner == authentication.name")
public Account read(Long id) { }
```

Lúc bị chặn thì method đã chạy xong. Chỉ đặt `@PostAuthorize` lên thao tác đọc, vì email đã gửi không rút lại được.

## 3. Dùng cả rule URL và `@PreAuthorize`

Rule URL chặn thô ngay ở filter, như `/admin/**` cần role ADMIN. `@PreAuthorize` đặt ở service cho rule nghiệp vụ, và vẫn có hiệu lực khi job hay consumer gọi vào. Ở đó không có ai đăng nhập, nên job phải tự đặt một `Authentication` trước, thiếu nó Spring ném exception.

## Câu hỏi nối tiếp

- **Bật sẵn những gì?** `@PreAuthorize`, `@PostAuthorize`, `@PreFilter`, `@PostFilter`.
- **`hasRole` hay `hasAuthority`?** `hasRole('ADMIN')` kiểm authority `ROLE_ADMIN`; `hasAuthority` kiểm đúng chuỗi bạn ghi.
- **Bẫy:** Gọi `this.close(id)` trong cùng class thì lời gọi không qua proxy của Spring AOP, user thường cũng đóng được tài khoản.
