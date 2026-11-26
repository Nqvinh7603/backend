---
title: "Authentication khác authorization thế nào? 401 và 403 khác nhau ra sao?"
level: junior
access: free
order: 10
tags: [authentication, authorization, http-status]
posts: [xac-thuc-session-cookie-va-jwt, phan-quyen-rbac-sso-va-oauth2, spring-security-rest-jwt-resource-server]
related: [rbac-abac-permission-checks, spring-security-filter-chain-jwt-filter, idor-object-level-authorization]
---

## Trả lời ngắn

Authentication (AuthN) trả lời "bạn là ai" — kiểm mật khẩu, token, chứng chỉ. Authorization (AuthZ) trả lời "bạn được làm gì" — kiểm quyền trên tài nguyên cụ thể. AuthN luôn đi trước AuthZ. Thiếu hoặc sai danh tính thì trả 401 Unauthorized; đã biết là ai nhưng không đủ quyền thì trả 403 Forbidden.

## Giải thích sâu

### Trong Spring Security

- `AuthenticationEntryPoint` được gọi khi request chưa xác thực (không có token, token hết hạn, chữ ký sai) → 401, kèm header `WWW-Authenticate: Bearer error="invalid_token"` với resource server.
- `AccessDeniedHandler` được gọi khi đã xác thực nhưng `AuthorizationManager` từ chối (`hasAuthority`, `@PreAuthorize`) → 403.
- Cả hai do `ExceptionTranslationFilter` xử lý, nằm trong filter chain, trước khi request tới controller.

| | Authentication | Authorization |
|---|---|---|
| Câu hỏi | Ai đang gọi? | Được phép làm gì? |
| Đầu vào | Credential (password, JWT, mTLS) | Danh tính + quyền + tài nguyên |
| Lỗi | 401 | 403 |
| Ví dụ | Đăng nhập, verify JWT | `hasAuthority('orders:write')`, kiểm owner |

Tên "401 Unauthorized" là di sản đặt tên kém của HTTP: nghĩa thật là "unauthenticated".

### Trả 404 thay vì 403?

Với tài nguyên của người khác (`/orders/124`), nhiều hệ trả 404 để không lộ việc tài nguyên tồn tại. Đây là lựa chọn có chủ đích, cần thống nhất toàn API.

## Mẹo trả lời / Câu hỏi nối tiếp

- Nối tiếp hay gặp: "Token hết hạn thì 401 hay 403?" → 401, client nên refresh rồi thử lại; 403 thì refresh vô ích.
- Ý ghi điểm Senior: AuthZ có hai tầng — function-level (được gọi endpoint không) và object-level (được đụng bản ghi này không); thiếu tầng hai là IDOR.
- Nhắc rằng AuthN có thể ủy thác cho IdP (OIDC) còn AuthZ thường vẫn nằm ở service sở hữu dữ liệu.
- **Hiểu lầm thường gặp:** trả 403 cho mọi lỗi bảo mật; client không phân biệt được lúc cần đăng nhập lại và lúc thật sự bị cấm.
