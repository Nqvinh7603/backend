---
title: "CSRF hoạt động thế nào, và khi nào được phép tắt CSRF trong Spring Security?"
level: mid
access: pro
order: 230
subtopic: web-attacks
tags: [csrf, spring-security, cors]
posts: [tan-cong-web-va-owasp-top-10, spring-security-rest-jwt-resource-server]
related: [xss-vs-csrf-and-csp, spa-token-storage-cookie-flags, owasp-top-10-spring-boot]
---

## Trả lời ngắn

**CSRF** (giả mạo request từ site khác) chỉ tồn tại khi **trình duyệt tự động gửi credential**: cookie, Basic auth, client certificate. API xác thực bằng **`Authorization: Bearer`** mà JS phải tự gắn thì trang khác không khiến trình duyệt gửi kèm token được, nên **tắt CSRF là hợp lý**. Đã dùng **session cookie** (kể cả SPA gọi REST) thì phải **giữ CSRF bật**.

## 1. Spring Security chống CSRF thế nào?

`CsrfFilter` sinh token, bắt mọi request không an toàn (POST/PUT/PATCH/DELETE) gửi lại token qua header hoặc form field. Trang tấn công **không đọc được token** nhờ Same-Origin Policy. Đó cũng là lý do **GET phải an toàn** (không đổi dữ liệu): GET không bị kiểm CSRF.

## 2. SPA dùng cookie session cấu hình sao?

```java
http.csrf(csrf -> csrf
    .csrfTokenRepository(CookieCsrfTokenRepository.withHttpOnlyFalse())
    .csrfTokenRequestHandler(new SpaCsrfTokenRequestHandler()));
```

JS đọc cookie `XSRF-TOKEN` và gửi header `X-XSRF-TOKEN` (double-submit). Từ **Spring Security 7** (Spring Boot 4) có sẵn **`csrf.spa()`** gói cấu hình này; bản 6 phải tự ráp. Thêm lớp thứ hai: cookie `SameSite=Lax` và kiểm header `Origin`.

## 3. Review PR: tắt CSRF + CORS `*` + `th:utext`?

- **Tắt CSRF** trong app dùng form login/session: mở cửa CSRF. Chỉ chấp nhận nếu chỉ còn Bearer token.
- **CORS `*`**: không đi cùng `allowCredentials(true)` (trình duyệt chặn); người ta hay "sửa" bằng phản chiếu mọi `Origin` + credentials, còn tệ hơn. Dùng whitelist origin.
- **`th:utext`** render HTML không escape: **stored XSS**, mà XSS thì vô hiệu mọi biện pháp chống CSRF. Dùng `th:text` hoặc sanitize.

Kết luận: request changes, mỗi điểm kèm lý do và cách sửa.

## Tóm tắt

- CSRF cần credential mà trình duyệt tự gắn (cookie).
- Bearer token trong header: tắt CSRF được.
- Session cookie: giữ CSRF, SPA dùng double-submit (`csrf.spa()` ở Spring Security 7).
- XSS phá mọi lớp chống CSRF.

## Câu hỏi nối tiếp

- **CORS có chống CSRF không?** Không; CORS chỉ quyết định JS có đọc được response, form POST đơn giản vẫn được gửi.
- **Giải thích CSRF ngắn gọn?** "Ambient credentials": trình duyệt tự gắn, thay vì nhớ máy móc "REST thì tắt CSRF".
- **Login/logout có cần chống CSRF?** Có: login CSRF ép nạn nhân đăng nhập vào tài khoản kẻ tấn công.
- **Bẫy:** "API REST thì luôn tắt CSRF." Sai nếu xác thực bằng cookie.
