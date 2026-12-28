---
title: "Ẩn nút Xoá với user thường đã đủ chưa? Chặn endpoint theo role trong Spring Security và thấy 401, 403 bằng request thật thế nào?"
level: junior
access: pro
order: 510
subtopic: authorization
tags: [spring-security, authorization, roles, 401, 403]
posts: [phan-quyen-rbac-sso-va-oauth2, spring-security-rest-jwt-resource-server]
related: [authentication-vs-authorization-401-403, rbac-abac-permission-checks, idor-object-level-authorization]
quiz:
  question: "Frontend đã ẩn nút Xoá sản phẩm với user thường. Một user gửi thẳng `DELETE /api/products/7` bằng curl kèm token của mình. Đúng là gì?"
  options:
    - "Bị chặn, vì frontend đã ẩn nút"
    - "Trả 401 vì user này chưa đăng nhập"
    - "Trả 200 nếu backend tin vào giao diện"
    - "Backend phải tự kiểm role và trả 403"
  answer: 3
  why: "Ẩn nút chỉ là trải nghiệm, ai cũng gọi thẳng API được. Server biết user là ai (token hợp lệ) nhưng thiếu quyền, nên phải tự chặn và trả 403; 401 dành cho request chưa xác thực."
  wrong:
    - "curl không đi qua frontend, nên nút có ẩn hay không cũng chẳng chặn được request nào."
    - "User có gửi token hợp lệ của mình nên đã xác thực rồi. Thiếu quyền là 403."
    - "Đó chính là lỗ hổng chứ không phải cách làm đúng: backend tin giao diện thì user nào cũng xoá được."
---

## Trả lời ngắn

Chưa đủ. Ẩn nút chỉ đổi giao diện, còn API vẫn nhận request gửi thẳng. Server phải kiểm quyền cho từng endpoint.

| Request | Kết quả |
|---|---|
| Không token, token sai, hết hạn | 401 Unauthorized |
| Token USER gọi API của ADMIN | 403 Forbidden |
| Token ADMIN | 2xx |

**3 ý phải nói:**

1. Mọi API đều gọi thẳng được.
2. 401: chưa biết là ai; 403: biết nhưng cấm.
3. Mặc định chặn, mở từng đường.

## 1. Khai role cho từng endpoint trong `SecurityFilterChain`

Mở DevTools, chép một request của chính mình thành lệnh curl, đổi thành `DELETE /api/products/7` là user thường đã gọi được API xoá. Luật chặn vì thế phải nằm ở backend:

```java
@Bean
SecurityFilterChain api(HttpSecurity http) throws Exception {
    return http
        .csrf(csrf -> csrf.disable())   // API chỉ nhận Bearer token, không dùng cookie
        .authorizeHttpRequests(auth -> auth
            .requestMatchers(HttpMethod.GET, "/api/products/**").permitAll()
            .requestMatchers(HttpMethod.DELETE, "/api/products/**").hasRole("ADMIN")
            .anyRequest().authenticated())
        .oauth2ResourceServer(o -> o.jwt(Customizer.withDefaults()))
        .build();
}
```

Spring xét luật từ trên xuống và dừng ở luật khớp đầu tiên. Dòng `anyRequest()` ở cuối giữ cho endpoint mới thêm không bị mở ngoài ý muốn. Cần kiểm ngay ở method service thì bật `@EnableMethodSecurity` và dùng `@PreAuthorize("hasRole('ADMIN')")`.

## 2. Gửi ba request để thấy 401, 403 và 204

```bash
curl -i -X DELETE localhost:8080/api/products/7                          # 401
curl -i -X DELETE -H "Authorization: Bearer $USER_TOKEN" .../products/7   # 403
curl -i -X DELETE -H "Authorization: Bearer $ADMIN_TOKEN" .../products/7  # 204
```

Dòng cuối ra 204 khi role trong token đã được đổi thành `ROLE_ADMIN`. Sau đó viết lại thành test `MockMvc` với `@WithMockUser(roles = "USER")`, để ai gỡ nhầm luật thì test đỏ.

## Câu hỏi nối tiếp

- **Role đúng nhưng sửa đơn của người khác?** Đó là IDOR, phải kiểm thêm chủ sở hữu của bản ghi.
- **Sao `hasRole("ADMIN")` vẫn 403 với token admin?** `hasRole` tìm `ROLE_ADMIN`, còn JWT mặc định cho ra `SCOPE_...`. Cần map claim chứa role bằng `JwtAuthenticationConverter`.
- **Bẫy:** Chặn route `/admin` trong React rồi bỏ qua backend. Người dùng Postman không hề tải trang React, và lệnh xoá vẫn chạy.
