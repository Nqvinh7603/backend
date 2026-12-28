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

Authentication xác định bạn là ai, authorization xét bạn được làm gì. Chưa biết bạn là ai thì trả 401, biết rồi mà không đủ quyền thì trả 403.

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

## 1. Thiếu token trả 401, thiếu role trả 403

Gọi `DELETE /admin/users/5` ba lần. Lần đầu không gửi token. API không biết ai đang gọi nên trả 401. Lần hai gửi JWT của một user thường: chữ ký đúng, còn hạn, nhưng role là `USER`, nên API trả 403. Lần ba dùng token của admin thì xoá được.

Kiểm JWT hay mật khẩu là authentication. Kiểm role hay quyền trên từng tài nguyên là authorization.

Client gặp 401 thì refresh token hoặc đăng nhập lại rồi thử lần nữa. Gặp 403 thì dừng, vì token mới vẫn mang role `USER`.

## 2. `AuthenticationEntryPoint` và `AccessDeniedHandler` trong Spring Security

```java
http.authorizeHttpRequests(a -> a.requestMatchers("/admin/**").hasRole("ADMIN")
                                 .anyRequest().authenticated());
```

Request chưa xác thực đi vào `AuthenticationEntryPoint`, đã xác thực mà thiếu quyền thì vào `AccessDeniedHandler`. Muốn đổi JSON trả về thì sửa ở hai chỗ này.

Nếu cấu hình chỉ có đoạn trên, request không token lại nhận 403, vì entry point mặc định của Spring Security trả 403. Bật `oauth2ResourceServer` với JWT thì mới ra 401.

## 3. Trả 404 thay cho 403 để giấu đơn hàng

Bạn gọi `GET /orders/123`, đơn của người khác, và nhận 403, vậy là biết đơn 123 có thật. Thử các số khác sẽ đoán được có bao nhiêu đơn. Trả 404 như khi đơn không tồn tại thì không lộ gì.

## Câu hỏi nối tiếp

- **Token hết hạn trả gì?** 401, để client refresh rồi thử lại.
- **Kiểm quyền trên từng bản ghi ở đâu?** Ở tầng service, ví dụ `@PreAuthorize` kiểm chủ sở hữu.
- **Bẫy:** Trả 401 cho người đã đăng nhập mà thiếu quyền thì client có thể cứ refresh token rồi gọi lại mãi. Trường hợp này là 403.
