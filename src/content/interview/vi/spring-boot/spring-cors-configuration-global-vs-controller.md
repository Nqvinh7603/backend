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

CORS là luật của **trình duyệt**: trang khác origin chỉ đọc được response khi server cho phép. Spring có `@CrossOrigin` cho từng controller, `addCorsMappings` cho cả app. Có Spring Security thì bật `http.cors()`.

| Cách | Phạm vi |
|---|---|
| `@CrossOrigin` | Một controller hoặc method |
| `WebMvcConfigurer.addCorsMappings` | Cả app, theo path |
| `http.cors()` | Bắt buộc khi có Spring Security |

**3 ý phải nói:**

1. Trình duyệt chặn, server chỉ khai báo.
2. Cấu hình global dễ kiểm soát hơn.
3. Có Security thì bật `http.cors()`.

## 1. Cấu hình global viết thế nào?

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

## 2. Vì sao có Spring Security thì vẫn bị chặn?

Request **preflight** `OPTIONS` không mang cookie hay token, nên filter của Security từ chối trước khi tới Spring MVC. Bật `http.cors(Customizer.withDefaults())` để CORS được xử lý trước.

## 3. Lỗi hay gặp là gì?

`allowedOrigins("*")` đi cùng `allowCredentials(true)` bị Spring từ chối bằng exception. Liệt kê origin cụ thể hoặc dùng `allowedOriginPatterns`.

## Câu hỏi nối tiếp

- **Vì sao Postman gọi được mà trình duyệt lỗi?** Postman không áp dụng CORS.
- **Preflight là gì?** Request `OPTIONS` trình duyệt gửi trước để hỏi server có cho phép không.
- **Bẫy:** "CORS bảo vệ API khỏi người lạ." Không; nó chỉ ngăn JavaScript ở trang khác đọc response. Bảo vệ API là việc của xác thực.
