---
title: "Mô tả đường đi của một request trong Spring MVC qua DispatcherServlet?"
level: mid
access: free
order: 450
subtopic: web-mvc
tags: [spring-mvc, dispatcherservlet, request-flow]
posts: [spring-mvc-dispatcherservlet-va-view]
related: [spring-controller-vs-restcontroller, servlet-filter-vs-handlerinterceptor, spring-restcontrolleradvice-exception-handling]
---

## Trả lời ngắn

Request đi qua Tomcat và **chuỗi filter**, tới **`DispatcherServlet`**. Nó hỏi **`HandlerMapping`** để tìm method controller cùng interceptor, rồi dùng **`HandlerAdapter`** để gọi method; argument resolver bind tham số, message converter đọc/ghi body. Kết quả là JSON hoặc tên view để render. Có exception thì **`HandlerExceptionResolver`** xử lý, đó là nơi `@ControllerAdvice` hoạt động.

## 1. Từng bước cụ thể?

1. **Filter chain** (servlet): encoding, Spring Security, CORS, logging. Chạy trước Spring MVC.
2. **HandlerMapping**: `RequestMappingHandlerMapping` khớp URL, HTTP method, header, `produces/consumes`.
3. **Interceptor `preHandle`**: trả `false` để chặn.
4. **HandlerAdapter**: gọi method; `HandlerMethodArgumentResolver` tạo tham số (`@PathVariable`, `@RequestBody` qua Jackson, `Pageable`), chạy `@Valid`.
5. **Return value**: `@ResponseBody` → `HttpMessageConverter` chọn theo header `Accept`; còn lại → `ModelAndView`.
6. **`postHandle`**, render view, **`afterCompletion`**.

## 2. HandlerAdapter để làm gì?

Để `DispatcherServlet` **không phụ thuộc kiểu handler**: method có annotation, `HttpRequestHandler`, functional endpoint đều gọi được qua adapter tương ứng.

## 3. Muốn controller nhận tham số tự định nghĩa?

Viết `HandlerMethodArgumentResolver`, đăng ký qua `WebMvcConfigurer`:

```java
@Configuration
class WebConfig implements WebMvcConfigurer {
    @Override
    public void addArgumentResolvers(List<HandlerMethodArgumentResolver> resolvers) {
        resolvers.add(new CurrentUserArgumentResolver());   // controller nhận thẳng CurrentUser
    }
}
```

## 4. Vì sao không thêm `@EnableWebMvc`?

Nó **tắt `WebMvcAutoConfiguration`**: mất cấu hình Jackson của Boot, static resource, message converter mặc định. Muốn tuỳ biến thì chỉ implement `WebMvcConfigurer`.

## Tóm tắt

- Filter → DispatcherServlet → HandlerMapping → interceptor → HandlerAdapter → converter/view.
- Argument resolver bind tham số, message converter đọc/ghi body.
- Exception đi qua `HandlerExceptionResolver` (`@ControllerAdvice`).
- Tuỳ biến bằng `WebMvcConfigurer`, không `@EnableWebMvc`.

## Câu hỏi nối tiếp

- **Lỗi 406 Not Acceptable?** Không converter nào ghi được kiểu mà `Accept` yêu cầu.
- **Mỗi request dùng bao nhiêu thread?** Với Tomcat, một thread suốt luồng này; từ Java 21 (nay là Java 25 LTS) có thể bật `spring.threads.virtual.enabled=true`.
- **`/users/` còn khớp `/users` không?** Không. Từ Spring Framework 6 (Boot 3) trailing slash không còn được khớp mặc định.
- **Bẫy:** "Spring Security là interceptor." Nó là servlet filter (`DelegatingFilterProxy`), chạy trước `DispatcherServlet`.
