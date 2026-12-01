---
title: "CORS là gì, và vì sao Postman gọi API được mà trình duyệt lại báo lỗi CORS?"
level: mid
access: free
order: 140
subtopic: http-network
tags: [cors, browser, security, http]
posts: [web-va-rest-api]
related: [http-methods-get-post-put-delete, http-vs-https-tls-handshake]
quiz:
  question: "JS ở `app.com` gửi một `POST` đơn giản (form) tới `api.com`, trình duyệt báo lỗi CORS. Request có tới server không?"
  options:
    - "Không: trình duyệt chặn request trước khi gửi đi"
    - "Không: server tự từ chối vì `Origin` không nằm trong danh sách"
    - "Có, nhưng server tự rollback khi thấy origin lạ"
    - "Có: server vẫn xử lý; trình duyệt chỉ chặn JS đọc response"
  answer: 3
  why: "Với request đơn giản, CORS chỉ chặn JS đọc kết quả, request vẫn tới và được xử lý. Vì vậy CORS không bảo vệ API; chỉ request cần preflight mà preflight hỏng mới không được gửi."
---

## Trả lời ngắn

**CORS** là luật của **trình duyệt**: JS ở origin A chỉ đọc được response từ origin B khi B trả **`Access-Control-Allow-Origin`** phù hợp. Postman, curl, service backend không phải trình duyệt nên không bị chặn, vì vậy **CORS không bảo vệ API**.

```mermaid
flowchart TD
  J["JS ở origin A"] --> B["trình duyệt"]
  B -->|"preflight OPTIONS nếu cần"| S["server origin B"]
  S -->|"Access-Control-Allow-Origin"| B
  B -->|"header khớp"| OK["JS đọc được"]
  B -->|"không khớp"| X["chặn JS đọc"]
  P["Postman / curl"] -->|"không có CORS"| S
```

**3 ý phải nói:**

1. Request đơn giản **vẫn tới server**; trình duyệt chỉ **chặn JS đọc** response. Bảo vệ thật là **xác thực và phân quyền**.
2. Request không "đơn giản" thì trình duyệt gửi **preflight `OPTIONS`** trước; preflight không qua thì request thật **không được gửi**.
3. Có Spring Security thì bật **`http.cors(...)`**; không dùng **`*` cùng credentials**.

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

## Câu hỏi nối tiếp

- **Debug lỗi CORS?** Xem tab Network, request `OPTIONS` trả gì; lỗi CORS hay che lỗi thật như `401` hoặc `500` thiếu header.
- **Bỏ hẳn CORS được không?** Đặt frontend và API cùng origin qua reverse proxy (`/api` → backend).
- **`maxAge` để làm gì?** Giảm số preflight, giảm độ trễ cho SPA.
- **Bẫy:** "CORS chặt bảo vệ API khỏi client lạ." Chỉ trình duyệt tuân thủ CORS; xác thực và phân quyền mới là bảo vệ thật.
