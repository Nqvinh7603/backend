---
title: "CORS là gì, và vì sao Postman gọi API được mà trình duyệt lại báo lỗi CORS?"
level: mid
access: free
order: 120
tags: [cors, browser, security, http]
posts: [web-va-rest-api]
related: [http-methods-get-post-put-delete, http-vs-https-tls-handshake]
---

## Trả lời ngắn

CORS là cơ chế của **trình duyệt** cho phép server nới lỏng same-origin policy: JavaScript ở origin A chỉ đọc được response từ origin B nếu B trả header `Access-Control-Allow-Origin` phù hợp. Postman, curl hay service backend không phải trình duyệt nên không áp dụng same-origin policy — request vẫn tới server, chỉ là trình duyệt chặn JavaScript đọc kết quả. Vì vậy CORS không phải cơ chế bảo vệ API.

## Giải thích sâu

### Origin và hai loại request
Origin = scheme + host + port; `https://app.example.com` và `https://api.example.com` là hai origin khác nhau.
- **Simple request** (GET/POST với header và content type đơn giản): trình duyệt gửi luôn, kiểm header response rồi mới cho JS đọc.
- **Preflight**: với `PUT/DELETE`, `Content-Type: application/json`, header `Authorization`… trình duyệt gửi `OPTIONS` trước với `Access-Control-Request-Method/Headers`; server phải trả các header cho phép, nếu không request thật không được gửi.

### Cấu hình Spring
```java
@Bean
CorsConfigurationSource corsConfigurationSource() {
    var c = new CorsConfiguration();
    c.setAllowedOrigins(List.of("https://app.example.com"));
    c.setAllowedMethods(List.of("GET", "POST", "PUT", "DELETE"));
    c.setAllowedHeaders(List.of("Authorization", "Content-Type"));
    c.setAllowCredentials(true);
    c.setMaxAge(3600L); // cache preflight
    var src = new UrlBasedCorsConfigurationSource();
    src.registerCorsConfiguration("/api/**", c);
    return src;
}
```
Với Spring Security, bật `http.cors(...)` để preflight `OPTIONS` không bị chặn bởi filter xác thực trước khi tới cấu hình CORS — lỗi phổ biến nhất.

### Lưu ý bảo mật
- `allowCredentials(true)` không đi với `*`; đừng phản chiếu nguyên header `Origin` của request — tương đương cho mọi site đọc dữ liệu kèm cookie người dùng.
- CORS không chống CSRF: form POST đơn giản vẫn được gửi kèm cookie. Dùng `SameSite` cookie và CSRF token.

## Mẹo trả lời / Câu hỏi nối tiếp

- Debug: xem tab Network, request `OPTIONS` trả gì; lỗi CORS thường che giấu lỗi thật như `401` hoặc `500` thiếu header.
- Giải pháp kiến trúc: đặt frontend và API cùng origin qua reverse proxy (`/api` → backend) để bỏ hẳn CORS và preflight.
- `maxAge` giảm số preflight, giảm độ trễ cho SPA.
- **Hiểu lầm thường gặp:** cấu hình CORS chặt sẽ bảo vệ API khỏi client lạ. Chỉ trình duyệt tuân thủ CORS; xác thực và phân quyền mới là bảo vệ thật.
