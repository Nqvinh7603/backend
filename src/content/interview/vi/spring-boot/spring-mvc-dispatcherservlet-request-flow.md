---
title: "Mô tả đường đi của một request trong Spring MVC qua DispatcherServlet?"
level: mid
access: free
order: 350
subtopic: web-mvc
tags: [spring-mvc, dispatcherservlet, request-flow]
posts: [spring-mvc-dispatcherservlet-va-view]
related: [spring-controller-vs-restcontroller, servlet-filter-vs-handlerinterceptor, spring-restcontrolleradvice-exception-handling]
quiz:
  question: "Bạn muốn thêm interceptor và converter cho app Spring Boot. Thêm `@EnableWebMvc` vào một class config thì có vấn đề gì?"
  options:
    - "Không vấn đề gì: đó là cách chuẩn để tuỳ biến MVC"
    - "Interceptor sẽ chạy trước filter thay vì sau"
    - "Mọi controller chuyển sang trả view thay vì JSON"
    - "Nó tắt auto-config MVC của Boot; chỉ nên implement `WebMvcConfigurer`"
  answer: 3
  why: "`@EnableWebMvc` nạp cấu hình MVC thủ công nên `WebMvcAutoConfiguration` lùi lại, mất các mặc định như static resource, converter. Implement `WebMvcConfigurer` thì thêm vào mà vẫn giữ mặc định."
---

## Trả lời ngắn

Request qua **chuỗi filter** tới **`DispatcherServlet`**; nó hỏi **`HandlerMapping`** tìm controller, dùng **`HandlerAdapter`** gọi method, rồi ghi JSON hoặc render view. Có exception thì **`HandlerExceptionResolver`** xử lý, nơi `@ControllerAdvice` hoạt động.

```mermaid
flowchart TD
  F["Filter chain"] --> D["DispatcherServlet"]
  D --> M["HandlerMapping<br/>controller + interceptor"]
  M --> A["HandlerAdapter<br/>bind tham số, gọi method"]
  A --> C["Message converter<br/>ghi JSON"]
  A -->|"exception"| E["HandlerExceptionResolver<br/>@ControllerAdvice"]
```

**3 ý phải nói:**

1. Filter → **DispatcherServlet** → **HandlerMapping** → interceptor → **HandlerAdapter** → converter hoặc view.
2. **Argument resolver** bind tham số, **message converter** đọc/ghi body.
3. Exception đi qua **`HandlerExceptionResolver`** (`@ControllerAdvice`); tuỳ biến bằng **`WebMvcConfigurer`**, không thêm `@EnableWebMvc`.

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

## Câu hỏi nối tiếp

- **Lỗi 406 Not Acceptable?** Không converter nào ghi được kiểu mà `Accept` yêu cầu.
- **Mỗi request dùng bao nhiêu thread?** Với Tomcat, một thread suốt luồng này; từ Java 21 (nay là Java 25 LTS) có thể bật `spring.threads.virtual.enabled=true`.
- **`/users/` còn khớp `/users` không?** Không. Từ Spring Framework 6 (Boot 3) trailing slash không còn được khớp mặc định.
- **Bẫy:** "Spring Security là interceptor." Nó là servlet filter (`DelegatingFilterProxy`), chạy trước `DispatcherServlet`.
