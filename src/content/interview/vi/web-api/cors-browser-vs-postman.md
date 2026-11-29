---
title: "CORS là gì, và vì sao Postman gọi API được mà trình duyệt lại báo lỗi CORS?"
level: mid
access: free
order: 140
subtopic: http-network
tags: [cors, browser, security, http]
posts: [web-va-rest-api]
related: [http-methods-get-post-put-delete, http-vs-https-tls-handshake]
---

## Trả lời ngắn

**CORS** (chia sẻ tài nguyên khác origin) là cơ chế của **trình duyệt** cho phép server nới lỏng **same-origin policy**: JavaScript ở origin A chỉ đọc được response từ origin B nếu B trả header `Access-Control-Allow-Origin` phù hợp. Postman, curl hay service backend **không phải trình duyệt** nên không áp dụng: request vẫn tới server, chỉ là trình duyệt chặn JS đọc kết quả. Vì vậy **CORS không bảo vệ API**.

## 1. Origin là gì?

**Origin = scheme + host + port.** `https://app.example.com` và `https://api.example.com` là hai origin khác nhau.

## 2. Simple request khác preflight thế nào?

- **Simple request** (GET/POST, header và content type đơn giản): trình duyệt gửi luôn, kiểm header response rồi mới cho JS đọc.
- **Preflight**: với `PUT/DELETE`, `Content-Type: application/json`, header `Authorization`…, trình duyệt gửi **`OPTIONS`** trước với `Access-Control-Request-Method/Headers`. Server không trả header cho phép thì request thật **không được gửi**.

## 3. Cấu hình trong Spring thế nào?

```java
@Bean
CorsConfigurationSource corsConfigurationSource() {
    var c = new CorsConfiguration();
    c.setAllowedOrigins(List.of("https://app.example.com"));
    c.setAllowedMethods(List.of("GET", "POST", "PUT", "DELETE"));
    c.setAllowedHeaders(List.of("Authorization", "Content-Type"));
    c.setAllowCredentials(true);
    c.setMaxAge(3600L);                        // cache preflight 1 giờ
    var src = new UrlBasedCorsConfigurationSource();
    src.registerCorsConfiguration("/api/**", c);
    return src;
}
```

Với Spring Security, bật **`http.cors(...)`**, nếu không preflight `OPTIONS` bị filter xác thực chặn trước khi tới cấu hình CORS: lỗi phổ biến nhất.

## 4. Lưu ý bảo mật?

- `allowCredentials(true)` **không đi với `*`**. Đừng phản chiếu nguyên header `Origin` của request: tương đương cho mọi site đọc dữ liệu kèm cookie người dùng.
- **CORS không chống CSRF**: form POST đơn giản vẫn gửi kèm cookie. Dùng cookie `SameSite` và CSRF token.

## 5. Spring có những cách cấu hình CORS nào?

| Cách | Phạm vi | Ghi chú |
|---|---|---|
| `@CrossOrigin` | Một controller/method | Nhanh, nhưng origin rải khắp code |
| `WebMvcConfigurer.addCorsMappings` | Toàn Spring MVC | Không áp cho request bị Spring Security chặn trước |
| `CorsFilter` | Tầng filter | Khi không dùng Spring Security |
| `CorsConfigurationSource` + `http.cors(...)` | Spring Security | Nên dùng khi có Security |

Đưa danh sách origin ra **property theo môi trường** (dev, staging, prod). Cần wildcard subdomain kèm credentials thì dùng `setAllowedOriginPatterns("https://*.example.com")`, không phải `*`.

## Tóm tắt

- CORS là luật của trình duyệt, không phải của server.
- Postman/curl không bị CORS.
- Preflight `OPTIONS` cho request không đơn giản.
- Spring Security: bật `http.cors(...)`; không dùng `*` với credentials.

## Câu hỏi nối tiếp

- **Debug lỗi CORS?** Xem tab Network, request `OPTIONS` trả gì; lỗi CORS hay che lỗi thật như `401` hoặc `500` thiếu header.
- **Bỏ hẳn CORS được không?** Đặt frontend và API cùng origin qua reverse proxy (`/api` → backend).
- **`maxAge` để làm gì?** Giảm số preflight, giảm độ trễ cho SPA.
- **Bẫy:** "CORS chặt bảo vệ API khỏi client lạ." Chỉ trình duyệt tuân thủ CORS; xác thực và phân quyền mới là bảo vệ thật.
