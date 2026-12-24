---
title: "Mô tả đường đi của một request trong Spring MVC qua DispatcherServlet?"
level: mid
access: pro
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
  wrong:
    - "Đó là cách của Spring MVC thuần. Trong Boot, cách chuẩn là implement `WebMvcConfigurer` để giữ các mặc định."
    - "Filter luôn chạy trước `DispatcherServlet`, interceptor chạy bên trong nó. Annotation này không đổi thứ tự đó."
    - "`@RestController` vẫn ghi vào body. Cái mất là các mặc định của Boot như static resource và cấu hình converter."
---

## Trả lời ngắn

Request đi qua **chuỗi filter** tới **`DispatcherServlet`**; nó tìm controller qua **`HandlerMapping`**, gọi method qua **`HandlerAdapter`**, rồi ghi JSON hoặc render view. Có exception thì **`@ControllerAdvice`** xử lý.

```mermaid
flowchart TD
  F["Filter chain"] --> D["DispatcherServlet"]
  D --> M["HandlerMapping<br/>controller + interceptor"]
  M --> A["HandlerAdapter<br/>bind tham số, gọi method"]
  A --> C["Message converter<br/>ghi JSON"]
  A -->|"exception"| E["HandlerExceptionResolver<br/>@ControllerAdvice"]
```




**3 ý phải nói:**

1. Filter → DispatcherServlet → HandlerMapping → Adapter.
2. Message converter đọc, ghi JSON.
3. Tuỳ biến bằng `WebMvcConfigurer`, không `@EnableWebMvc`.

## 1. Từng bước cụ thể?

Giống tổng đài: lễ tân (filter) kiểm tra trước, tổng đài viên (`DispatcherServlet`) tra danh bạ (`HandlerMapping`) rồi nối máy tới đúng người (controller).

1. **Filter chain**: encoding, Spring Security, CORS.
2. **HandlerMapping**: khớp URL và HTTP method với controller.
3. **Interceptor `preHandle`**.
4. **HandlerAdapter**: tạo tham số (`@PathVariable`, `@RequestBody`), chạy `@Valid`, gọi method.
5. **Kết quả**: `HttpMessageConverter` ghi JSON, hoặc render view.

## 2. Muốn controller nhận tham số tự định nghĩa?

```java
@Configuration
class WebConfig implements WebMvcConfigurer {
    @Override
    public void addArgumentResolvers(List<HandlerMethodArgumentResolver> resolvers) {
        resolvers.add(new CurrentUserArgumentResolver());   // controller nhận CurrentUser
    }
}
```

## 3. Vì sao không thêm `@EnableWebMvc`?

Nó **tắt cấu hình MVC tự động của Boot**: mất cấu hình Jackson, static resource, converter mặc định. Muốn tuỳ biến thì chỉ implement `WebMvcConfigurer`.

## Câu hỏi nối tiếp

- **Lỗi 406 Not Acceptable?** Không converter nào trả được kiểu client yêu cầu trong `Accept`.
- **`/users/` còn khớp `/users` không?** Không, từ Spring Framework 6.
- **Bẫy:** "Spring Security là interceptor." Nó là filter, chạy trước `DispatcherServlet`.
