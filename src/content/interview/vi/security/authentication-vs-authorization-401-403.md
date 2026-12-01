---
title: "Authentication khác authorization thế nào? 401 và 403 khác nhau ra sao?"
level: junior
access: free
order: 110
subtopic: foundations
tags: [authentication, authorization, http-status]
posts: [xac-thuc-session-cookie-va-jwt, phan-quyen-rbac-sso-va-oauth2, spring-security-rest-jwt-resource-server]
related: [rbac-abac-permission-checks, spring-security-filter-chain-jwt-filter, idor-object-level-authorization]
quiz:
  question: "User đã đăng nhập với JWT hợp lệ, role `USER`, gọi `DELETE /admin/users/5` chỉ dành cho admin. API nên trả mã nào?"
  options:
    - "403, vì đã biết là ai nhưng không đủ quyền"
    - "401, vì user không có quyền admin"
    - "400, vì request không hợp lệ với role này"
    - "401, để client refresh token rồi thử lại"
  answer: 0
  why: "401 là chưa xác thực được (token thiếu hoặc hỏng), refresh rồi thử lại có thể qua. 403 là đã biết là ai mà thiếu quyền, refresh cũng vô ích."
---

## Trả lời ngắn

**Authentication** trả lời **"bạn là ai"**, **authorization** trả lời **"bạn được làm gì"**, và AuthN luôn đi trước. Chưa biết là ai thì **401**, biết rồi mà không đủ quyền thì **403**.

```mermaid
flowchart TD
  R["Request tới"] --> N{"Biết bạn là ai?"}
  N -->|"không, sai, hết hạn"| U["401 Unauthorized"]
  N -->|"có"| Z{"Đủ quyền?"}
  Z -->|"không"| F["403 Forbidden"]
  Z -->|"có"| OK["Xử lý request"]
```

**3 ý phải nói:**

1. **AuthN** kiểm credential (password, JWT, chứng chỉ); **AuthZ** kiểm quyền trên tài nguyên cụ thể.
2. **401**: client đăng nhập lại hoặc refresh rồi thử lại; **403**: refresh cũng vô ích.
3. Spring: **`AuthenticationEntryPoint`** → 401, **`AccessDeniedHandler`** → 403; tài nguyên của người khác thì cân nhắc trả **404**.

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

## Câu hỏi nối tiếp

- **Token hết hạn: 401 hay 403?** 401; client refresh rồi thử lại. Với 403 thì refresh vô ích.
- **AuthZ có mấy tầng?** Hai: function-level (được gọi endpoint không) và object-level (được đụng bản ghi này không); thiếu tầng hai là IDOR.
- **AuthN và AuthZ đặt ở đâu?** AuthN có thể uỷ thác cho IdP (OIDC); AuthZ thường vẫn nằm ở service sở hữu dữ liệu.
- **Bẫy:** "Trả 403 cho mọi lỗi bảo mật." Client không phân biệt được lúc cần đăng nhập lại và lúc thật sự bị cấm.
