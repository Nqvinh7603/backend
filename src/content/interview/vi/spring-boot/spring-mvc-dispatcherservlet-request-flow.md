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

Request qua chuỗi filter rồi tới `DispatcherServlet`. Nó tìm controller bằng `HandlerMapping`, gọi method qua `HandlerAdapter`, rồi ghi JSON hoặc render view. Có exception thì `@ControllerAdvice` xử lý.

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

## 1. Đường đi của `GET /orders/42`

1. Các filter chạy trước, trong đó có Spring Security. Endpoint cần đăng nhập mà thiếu token thì request dừng ở đây với 401.
2. `DispatcherServlet` hỏi `HandlerMapping` xem method nào khớp `GET /orders/{id}`, kèm các interceptor áp dụng cho nó.
3. `preHandle` của interceptor chạy.
4. `HandlerAdapter` đổi `42` thành tham số `id` rồi gọi method. Nếu có `@RequestBody` thì JSON được đọc và `@Valid` được kiểm ở bước này.
5. Method trả object, `HttpMessageConverter` ghi nó thành JSON. Controller trả tên view thì Spring render HTML.

## 2. Thêm argument resolver qua `WebMvcConfigurer`

Bước 4 mở rộng được. Đăng ký một resolver thì controller có thể khai báo thẳng tham số `CurrentUser`, khỏi lặp lại đoạn lấy user từ token:

```java
@Configuration
class WebConfig implements WebMvcConfigurer {
    @Override
    public void addArgumentResolvers(List<HandlerMethodArgumentResolver> resolvers) {
        resolvers.add(new CurrentUserArgumentResolver());   // controller nhận CurrentUser
    }
}
```

Interceptor và converter cũng thêm qua interface này.

## 3. `@EnableWebMvc` tắt auto-config MVC của Boot

Nhiều hướng dẫn cho Spring MVC thuần có annotation này. Thêm vào app Boot thì `WebMvcAutoConfiguration` không chạy nữa: file trong `/static` trả 404, converter JSON không còn theo cấu hình `spring.jackson.*`. Chỉ implement `WebMvcConfigurer` thì phần bạn thêm được cộng vào mặc định của Boot.

## Câu hỏi nối tiếp

- **Khi nào gặp 406 Not Acceptable?** Khi không converter nào ghi được kiểu mà client yêu cầu trong `Accept`.
- **`/users/` còn khớp `/users` không?** Không, từ Spring Framework 6.
- **Bẫy:** Xếp Spring Security vào nhóm interceptor là sai thứ tự. Nó là filter, chặn request trước khi tới `DispatcherServlet`, nên lỗi 401 từ filter mặc định không đi qua `@ControllerAdvice`.
