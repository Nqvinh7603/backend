---
title: "CORS là gì, và vì sao Postman gọi API được mà trình duyệt lại báo lỗi CORS?"
level: mid
access: pro
order: 140
subtopic: http-network
tags: [cors, browser, security, http]
posts: [web-va-rest-api]
related: [http-methods-get-post-put-delete, http-vs-https-tls-handshake]
quiz:
  question: "JS ở `app.com` gửi một `POST` đơn giản (form) tới `api.com` (server không cấu hình CORS), trình duyệt báo lỗi CORS. Request có tới server không?"
  options:
    - "Không: trình duyệt chặn request trước khi gửi đi"
    - "Không: server tự từ chối vì `Origin` không nằm trong danh sách"
    - "Có, nhưng server tự rollback khi thấy origin lạ"
    - "Có: server vẫn xử lý; trình duyệt chỉ chặn JS đọc response"
  answer: 3
  why: "Với request đơn giản, CORS chỉ chặn JS đọc kết quả, request vẫn tới và được xử lý. Vì vậy CORS không bảo vệ API; chỉ request cần preflight mà preflight hỏng mới không được gửi."
  wrong:
    - "Chặn trước khi gửi chỉ xảy ra khi preflight hỏng. Request đơn giản không có preflight nên được gửi thẳng."
    - "Server từ chối được thì request đã tới nơi rồi. Và CORS do trình duyệt thực thi, server không buộc phải chặn."
    - "Server không có cơ chế rollback theo origin. Dữ liệu đã ghi vẫn nằm đó, chỉ JS không đọc được response."
---

## Trả lời ngắn

CORS là luật của trình duyệt: JS ở origin A chỉ đọc được response của server B khi B cho phép bằng `Access-Control-Allow-Origin`. Postman không áp dụng luật này.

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

1. Request đơn giản vẫn tới server.
2. Request phức tạp có preflight `OPTIONS`.
3. Bảo vệ thật là xác thực, phân quyền.

## 1. Server trả `200` nhưng JS không đọc được response

Trang `https://app.example.com` gọi `fetch("https://api.example.com/products")`. Log server ghi `200`, còn console của trình duyệt báo lỗi CORS.

Origin gồm scheme, host và port. Hai địa chỉ trên khác host nên khác origin, và trình duyệt tìm header `Access-Control-Allow-Origin` trong response. Không có header cho phép thì nó không đưa kết quả cho JS. Postman gửi đúng request đó nhưng không kiểm header này, nên bạn thấy dữ liệu bình thường.

POST từ form thường cũng vậy: server đã xử lý và ghi dữ liệu xong, trình duyệt mới chặn JS đọc kết quả.

## 2. Preflight `OPTIONS` chạy trước `PUT`, `DELETE` và JSON

Với `PUT`, `DELETE`, `Content-Type: application/json` hay header `Authorization`, trình duyệt gửi `OPTIONS` để hỏi server có cho phép không. Server không trả các header cho phép thì request thật không được gửi, nên log chỉ có dòng `OPTIONS`.

## 3. Cấu hình CORS cùng Spring Security

```java
var c = new CorsConfiguration();
c.setAllowedOrigins(List.of("https://app.example.com"));
c.setAllowedMethods(List.of("GET", "POST", "PUT", "DELETE"));
c.setAllowedHeaders(List.of("Authorization", "Content-Type"));
c.setAllowCredentials(true);
```

Đưa cấu hình này vào `http.cors(...)`. Preflight không mang token, nên nếu CORS không được xử lý trước thì filter xác thực sẽ chặn nó. Khi `allowCredentials` là `true`, phải ghi rõ origin, không dùng `*`.

## Câu hỏi nối tiếp

- **Bỏ hẳn CORS được không?** Được, nếu frontend và API cùng origin qua reverse proxy (`/api` → backend).
- **CORS có chống CSRF không?** Không; dùng cookie `SameSite` và CSRF token.
- **Bẫy:** Chỉ cho phép một origin không làm API an toàn. Script chạy ngoài trình duyệt vẫn gọi được, và endpoint quên kiểm quyền vẫn lộ dữ liệu.
