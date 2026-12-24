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

**CORS** là luật của **trình duyệt**: JS trang A chỉ đọc response của server B khi B cho phép bằng **`Access-Control-Allow-Origin`**. Postman không bị chặn, nên **CORS không bảo vệ API**.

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

1. Request vẫn tới server.
2. Request phức tạp có preflight `OPTIONS`.
3. Bảo vệ thật là xác thực, phân quyền.

## 1. Origin là gì?

**Origin = scheme + host + port.** `https://app.example.com` và `https://api.example.com` là hai origin khác nhau.

Giống quy định của trường: học sinh (trình duyệt) không được mở thư gửi từ trường khác nếu chưa có giấy cho phép; người ngoài (Postman) thì chẳng bị quy định gì.

## 2. Preflight là gì?

Với `PUT`, `DELETE`, `Content-Type: application/json` hay header `Authorization`, trình duyệt gửi **`OPTIONS` hỏi trước**. Server không trả header cho phép thì request thật **không được gửi**.

## 3. Cấu hình trong Spring thế nào?

```java
var c = new CorsConfiguration();
c.setAllowedOrigins(List.of("https://app.example.com"));
c.setAllowedMethods(List.of("GET", "POST", "PUT", "DELETE"));
c.setAllowedHeaders(List.of("Authorization", "Content-Type"));
c.setAllowCredentials(true);
```

Có Spring Security thì bật **`http.cors(...)`**, không thì preflight bị chặn ở filter xác thực. **Không dùng `*` cùng credentials.**

## Câu hỏi nối tiếp

- **Bỏ hẳn CORS được không?** Đặt frontend và API cùng origin qua reverse proxy (`/api` → backend).
- **CORS có chống CSRF không?** Không; dùng cookie `SameSite` và CSRF token.
- **Bẫy:** "CORS chặt thì API an toàn." Chỉ trình duyệt tuân thủ CORS.
