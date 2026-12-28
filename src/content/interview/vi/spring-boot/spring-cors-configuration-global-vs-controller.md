---
title: "Cấu hình CORS trong Spring Boot thế nào? Global hay từng controller?"
level: mid
access: pro
order: 380
subtopic: web-mvc
tags: [cors, spring-mvc, spring-security]
posts: [spring-mvc-dispatcherservlet-va-view]
related: [cors-browser-vs-postman, servlet-filter-vs-handlerinterceptor]
quiz:
  question: "App đã cấu hình `addCorsMappings` đúng. Thêm Spring Security xong, request preflight `OPTIONS` từ trình duyệt bị trả 401. Vì sao?"
  options:
    - "`addCorsMappings` không dùng được với `@RestController`"
    - "Trình duyệt không gửi preflight cho request có header `Authorization`"
    - "Phải thêm `@CrossOrigin` lên mọi controller thì Security mới cho qua"
    - "Filter của Security chạy trước Spring MVC và chặn preflight vì nó không mang token"
  answer: 3
  why: "Preflight không mang cookie hay token. Filter của Spring Security chạy trước Spring MVC nên từ chối nó trước khi cấu hình CORS của MVC kịp chạy. Bật `http.cors()` để CORS được xử lý trước."
  wrong:
    - "`addCorsMappings` áp dụng cho mọi controller của Spring MVC, kể cả `@RestController`."
    - "Ngược lại: header `Authorization` chính là lý do trình duyệt gửi preflight."
    - "`@CrossOrigin` cũng do Spring MVC xử lý, nên vẫn nằm sau filter của Security."
---

## Trả lời ngắn

CORS là luật của trình duyệt: JavaScript ở origin khác chỉ đọc được response khi server cho phép. Cấu hình cả app bằng `addCorsMappings`; `@CrossOrigin` cho ngoại lệ. Có Spring Security thì thêm `http.cors()`.

| Cách | Phạm vi |
|---|---|
| `@CrossOrigin` | Một controller hoặc method |
| `WebMvcConfigurer.addCorsMappings` | Cả app, theo path |
| `http.cors()` | Bắt buộc khi có Spring Security |

**3 ý phải nói:**

1. Trình duyệt chặn, server chỉ khai báo.
2. Cấu hình global dễ kiểm soát hơn.
3. Có Security thì bật `http.cors()`.

## 1. `addCorsMappings` khai báo origin được phép cho cả app

Frontend ở `https://shop.example.com` gọi API ở `https://api.example.com`, console của trình duyệt báo `blocked by CORS policy`. Hai địa chỉ khác origin, nên API phải nói rõ là cho phép shop:

```java
@Configuration
class WebConfig implements WebMvcConfigurer {
    public void addCorsMappings(CorsRegistry registry) {
        registry.addMapping("/api/**")
            .allowedOrigins("https://shop.example.com")
            .allowedMethods("GET", "POST", "PUT", "DELETE")
            .allowCredentials(true);
    }
}
```

Để ở một chỗ thì thêm hay bỏ một origin chỉ sửa một dòng. Rải `@CrossOrigin` lên hai mươi controller thì rất dễ sót. Chỉ dùng nó khi một endpoint cần luật riêng, ví dụ widget cho site khác nhúng.

## 2. Spring Security trả 401 cho preflight `OPTIONS`

Trước request có header `Authorization`, trình duyệt gửi một request `OPTIONS` để hỏi server có cho phép không. Request này không mang cookie hay token. Filter của Security chạy trước Spring MVC, thấy chưa đăng nhập nên trả 401, và `addCorsMappings` không kịp chạy.

Thêm `http.cors(Customizer.withDefaults())` vào `SecurityFilterChain`. Security sẽ xử lý CORS trước bước xác thực và dùng lại cấu hình của MVC.

## 3. `allowedOrigins("*")` không đi cùng `allowCredentials(true)`

Spring ném exception khi gặp cặp này, vì nó cho mọi trang web gọi API kèm cookie của người dùng. Hãy liệt kê từng origin. Có nhiều subdomain thì dùng `allowedOriginPatterns("https://*.example.com")`.

## Câu hỏi nối tiếp

- **Vì sao Postman gọi được mà trình duyệt lỗi?** Postman không áp dụng CORS.
- **Request nào không cần preflight?** Request đơn giản, như `GET` không có header tự thêm.
- **Bẫy:** Đừng coi CORS là lớp bảo vệ API. Gọi bằng `curl` thì không có trình duyệt nào chặn, nên endpoint thiếu xác thực vẫn trả dữ liệu cho bất kỳ ai.
