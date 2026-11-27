---
title: "CSRF hoạt động thế nào, và khi nào được phép tắt CSRF trong Spring Security?"
level: mid
access: pro
order: 110
tags: [csrf, spring-security, cors]
posts: [tan-cong-web-va-owasp-top-10, spring-security-rest-jwt-resource-server]
related: [xss-vs-csrf-and-csp, spa-token-storage-cookie-flags, owasp-top-10-spring-boot]
---

## Trả lời ngắn

CSRF chỉ tồn tại khi trình duyệt tự động gửi credential — cookie, Basic auth, client certificate. Nếu API xác thực bằng `Authorization: Bearer` trong header mà JS phải tự gắn, trang khác không thể khiến trình duyệt gửi kèm token, nên tắt CSRF là hợp lý. Ngược lại, đã dùng session cookie (kể cả SPA gọi REST) thì phải giữ CSRF bật.

## Giải thích sâu

### Spring Security bảo vệ thế nào

`CsrfFilter` sinh token, yêu cầu mọi request không an toàn (POST/PUT/PATCH/DELETE) gửi lại token qua header hoặc form field. Trang tấn công không đọc được token nhờ Same-Origin Policy. Đó cũng là lý do GET phải an toàn (không đổi dữ liệu) — GET không được kiểm CSRF.

### SPA dùng cookie session

```java
http.csrf(csrf -> csrf
    .csrfTokenRepository(CookieCsrfTokenRepository.withHttpOnlyFalse())
    .csrfTokenRequestHandler(new SpaCsrfTokenRequestHandler()));
```

JS đọc cookie `XSRF-TOKEN` và gửi header `X-XSRF-TOKEN` (double-submit). Từ Spring Security 7 (Spring Boot 4) có `csrf.spa()` gói sẵn cấu hình này; bản 6 phải tự ráp repository và request handler. Kết hợp `SameSite=Lax` và kiểm header `Origin` làm lớp thứ hai.

### Review PR: tắt CSRF + CORS `*` + `th:utext`

- **Tắt CSRF** trong app dùng form login/session → mở CSRF. Chỉ chấp nhận nếu chỉ còn Bearer token.
- **CORS `*`**: không đi cùng `allowCredentials(true)` được (trình duyệt chặn); người ta hay "sửa" bằng cách phản chiếu mọi `Origin` + credentials — tệ hơn, mọi site đọc được dữ liệu người dùng. Dùng whitelist origin cụ thể.
- **`th:utext`** render HTML không escape → stored XSS, và XSS thì vô hiệu hoá mọi biện pháp chống CSRF. Dùng `th:text` hoặc sanitize.

Kết luận review: request changes, mỗi điểm kèm lý do và cách sửa.

## Mẹo trả lời / Câu hỏi nối tiếp

- Nối tiếp: "CORS có chống CSRF không?" → không; CORS chỉ quyết định JS có đọc được response, request đơn giản (form POST) vẫn được gửi.
- Ý ghi điểm: giải thích CSRF bằng "ambient credentials" — trình duyệt tự gắn — thay vì nhớ máy móc "REST thì tắt CSRF".
- Nhắc endpoint login và logout cũng cần chống CSRF (login CSRF ép nạn nhân vào tài khoản kẻ tấn công).
- **Hiểu lầm thường gặp:** "API REST thì luôn tắt CSRF" — sai nếu xác thực bằng cookie.
