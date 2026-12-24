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
  wrong:
    - "Thiếu quyền là 403. 401 dành cho lúc chưa xác thực được, còn ở đây JWT hợp lệ."
    - "400 là khi request sai cú pháp hay dữ liệu. Request này đúng dạng, chỉ là người gọi thiếu quyền."
    - "Token mới vẫn mang role `USER`, nên thử lại vẫn bị chặn y như cũ."
---

## Trả lời ngắn

**Authentication** trả lời **"bạn là ai"**, **authorization** trả lời **"bạn được làm gì"**. Chưa biết là ai thì **401**, biết rồi mà không đủ quyền thì **403**.

```mermaid
flowchart TD
  R["Request tới"] --> N{"Biết bạn là ai?"}
  N -->|"không, sai, hết hạn"| U["401 Unauthorized"]
  N -->|"có"| Z{"Đủ quyền?"}
  Z -->|"không"| F["403 Forbidden"]
  Z -->|"có"| OK["Xử lý request"]
```

**3 ý phải nói:**

1. Authentication luôn đi trước authorization.
2. 401: đăng nhập lại có thể qua; 403: vô ích.
3. Tài nguyên của người khác có thể trả 404.

## 1. Hai khái niệm khác nhau thế nào?

Giống vào toà nhà: bảo vệ kiểm thẻ nhân viên (bạn là ai); thẻ chỉ mở được tầng của phòng bạn (được làm gì).

| | Authentication | Authorization |
|---|---|---|
| Câu hỏi | bạn là ai | được làm gì |
| Kiểm gì | mật khẩu, JWT, chứng chỉ | role, quyền trên tài nguyên |
| Lỗi | 401 | 403 |

## 2. Spring Security xử lý ở đâu?

- `AuthenticationEntryPoint`: chưa xác thực → 401.
- `AccessDeniedHandler`: đã xác thực, thiếu quyền → 403.

```java
http.authorizeHttpRequests(a -> a.requestMatchers("/admin/**").hasRole("ADMIN")
                                 .anyRequest().authenticated());
```

## 3. Có nên trả 404 thay 403?

Với tài nguyên của người khác (`/orders/123` không phải của bạn), trả 404 để không lộ là bản ghi đó có tồn tại.

## Câu hỏi nối tiếp

- **Token hết hạn trả gì?** 401, client refresh rồi thử lại.
- **Phân quyền theo từng bản ghi ở đâu?** Ở tầng service, ví dụ `@PreAuthorize` kiểm chủ sở hữu.
- **Bẫy:** "Đã đăng nhập mà thiếu quyền thì trả 401." Đó là 403, vì server đã biết bạn là ai.
