---
title: "Authentication khác authorization thế nào? 401 và 403 khác nhau ra sao?"
level: junior
access: free
order: 110
subtopic: foundations
tags: [authentication, authorization, http-status]
posts: [xac-thuc-session-cookie-va-jwt, phan-quyen-rbac-sso-va-oauth2, spring-security-rest-jwt-resource-server]
related: [rbac-abac-permission-checks, spring-security-filter-chain-jwt-filter, idor-object-level-authorization]
---

## Trả lời ngắn

**Authentication** (AuthN, xác thực) trả lời **"bạn là ai"**: kiểm mật khẩu, token, chứng chỉ. **Authorization** (AuthZ, phân quyền) trả lời **"bạn được làm gì"** trên tài nguyên cụ thể. AuthN luôn đi trước AuthZ. Thiếu hoặc sai danh tính thì trả **401 Unauthorized**; đã biết là ai nhưng không đủ quyền thì trả **403 Forbidden**.

## 1. Hai khái niệm khác nhau thế nào?

| Tiêu chí | Authentication | Authorization |
|---|---|---|
| Câu hỏi | Ai đang gọi? | Được phép làm gì? |
| Đầu vào | Credential (password, JWT, mTLS) | Danh tính + quyền + tài nguyên |
| Lỗi | 401 | 403 |
| Ví dụ | Đăng nhập, verify JWT | `hasAuthority('orders:write')`, kiểm owner |

Tên "401 Unauthorized" là cách đặt tên kém của HTTP: nghĩa thật là **"unauthenticated"**.

## 2. Spring Security xử lý ở đâu?

- **`AuthenticationEntryPoint`**: request chưa xác thực (không token, hết hạn, chữ ký sai) → 401, kèm `WWW-Authenticate: Bearer error="invalid_token"` với resource server.
- **`AccessDeniedHandler`**: đã xác thực nhưng `AuthorizationManager` từ chối (`hasAuthority`, `@PreAuthorize`) → 403.
- Cả hai do **`ExceptionTranslationFilter`** xử lý trong filter chain, trước controller.

## 3. Có nên trả 404 thay 403?

Với tài nguyên của người khác (`/orders/124`), nhiều hệ trả **404** để **không lộ việc tài nguyên tồn tại**. Đó là lựa chọn có chủ đích, cần thống nhất toàn API.

## 4. Cấu hình hai tầng trong Spring Security thế nào?

```java
http.authorizeHttpRequests(auth -> auth
    .requestMatchers("/auth/**").permitAll()                // không cần đăng nhập
    .requestMatchers(HttpMethod.DELETE, "/users/**").hasAuthority("users:delete")
    .anyRequest().authenticated());                          // chỉ cần đăng nhập

@PreAuthorize("hasRole('ADMIN') or #userId == authentication.name")   // cần @EnableMethodSecurity
UserResponse getUser(String userId) { ... }
```

URL rule chặn thô ở filter chain; `@PreAuthorize` kiểm chi tiết hơn ở tầng method, kể cả theo tham số.

## Tóm tắt

- AuthN: bạn là ai; AuthZ: bạn được làm gì.
- 401: chưa xác thực; 403: không đủ quyền.
- Spring: `AuthenticationEntryPoint` → 401, `AccessDeniedHandler` → 403.
- Tài nguyên người khác: cân nhắc 404.

## Câu hỏi nối tiếp

- **Token hết hạn: 401 hay 403?** 401; client refresh rồi thử lại. Với 403 thì refresh vô ích.
- **AuthZ có mấy tầng?** Hai: function-level (được gọi endpoint không) và object-level (được đụng bản ghi này không); thiếu tầng hai là IDOR.
- **AuthN và AuthZ đặt ở đâu?** AuthN có thể uỷ thác cho IdP (OIDC); AuthZ thường vẫn nằm ở service sở hữu dữ liệu.
- **Bẫy:** "Trả 403 cho mọi lỗi bảo mật." Client không phân biệt được lúc cần đăng nhập lại và lúc thật sự bị cấm.
