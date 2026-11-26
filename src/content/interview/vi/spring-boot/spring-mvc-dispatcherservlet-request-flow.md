---
title: "Mô tả đường đi của một request trong Spring MVC qua DispatcherServlet?"
level: mid
access: free
order: 150
tags: [spring-mvc, dispatcherservlet, request-flow]
posts: [spring-mvc-dispatcherservlet-va-view]
related: [spring-controller-vs-restcontroller, servlet-filter-vs-handlerinterceptor, spring-restcontrolleradvice-exception-handling]
---

## Trả lời ngắn

Request đi qua servlet container (Tomcat) và chuỗi filter, rồi tới `DispatcherServlet`. Nó hỏi các `HandlerMapping` để tìm handler (method controller) cùng các interceptor; dùng `HandlerAdapter` để gọi handler, trong đó argument resolver bind tham số và message converter đọc/ghi body. Kết quả là body JSON hoặc tên view được `ViewResolver` render. Nếu có exception, `HandlerExceptionResolver` (nơi `@ControllerAdvice` hoạt động) xử lý.

## Giải thích sâu

Chi tiết từng bước:

1. **Filter chain** (servlet): encoding, Spring Security, CORS, logging. Chạy trước Spring MVC.
2. **HandlerMapping**: `RequestMappingHandlerMapping` khớp URL, HTTP method, header, `produces/consumes` với `@RequestMapping`.
3. **Interceptor `preHandle`**: có thể chặn request (trả `false`).
4. **HandlerAdapter**: `RequestMappingHandlerAdapter` gọi method. `HandlerMethodArgumentResolver` tạo tham số (`@PathVariable`, `@RequestBody` qua Jackson, `Pageable`...), validate `@Valid`.
5. **Return value handler**: `@ResponseBody` → `HttpMessageConverter` chọn theo header `Accept`; còn lại → `ModelAndView`.
6. **`postHandle`**, render view, rồi **`afterCompletion`**.

HandlerAdapter tồn tại để `DispatcherServlet` không phụ thuộc vào kiểu handler (method có annotation, `HttpRequestHandler`, functional endpoint). Muốn controller nhận thẳng một tham số tự định nghĩa (ví dụ `CurrentUser user`), viết một `HandlerMethodArgumentResolver` và đăng ký qua `WebMvcConfigurer`:

```java
@Configuration
class WebConfig implements WebMvcConfigurer {
    @Override
    public void addArgumentResolvers(List<HandlerMethodArgumentResolver> resolvers) {
        resolvers.add(new CurrentUserArgumentResolver());
    }
}
```

Không thêm `@EnableWebMvc` vào app Spring Boot: nó tắt `WebMvcAutoConfiguration`, làm mất cấu hình Jackson của Boot, static resource, message converter mặc định. Muốn tuỳ biến thì chỉ implement `WebMvcConfigurer`.

## Mẹo trả lời / Câu hỏi nối tiếp

- Nối tiếp: lỗi 406 Not Acceptable nghĩa là không converter nào ghi được kiểu mà `Accept` yêu cầu.
- Ý ghi điểm: với Tomcat mỗi request chiếm một thread suốt luồng này; Java 21 có thể bật `spring.threads.virtual.enabled=true`.
- Biết Spring Boot 3 bỏ trailing slash match mặc định: `/users/` không còn khớp `/users`.
- **Hiểu lầm thường gặp:** "Spring Security là interceptor". Nó là servlet filter (`DelegatingFilterProxy`), chạy trước `DispatcherServlet`.
