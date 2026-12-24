---
title: "Servlet filter và HandlerInterceptor khác nhau thế nào? Exception ném trong filter có tới @ControllerAdvice không?"
level: mid
access: pro
order: 360
subtopic: web-mvc
tags: [filter, interceptor, spring-security, error-handling]
posts: [spring-mvc-dispatcherservlet-va-view, xu-ly-loi-spring-boot, loi-thuong-gap-spring-boot-va-cach-debug]
related: [spring-mvc-dispatcherservlet-request-flow, spring-restcontrolleradvice-exception-handling, spring-api-error-response-design]
quiz:
  question: "Một servlet filter kiểm JWT ném `InvalidTokenException`. `@ExceptionHandler(InvalidTokenException.class)` trong `@RestControllerAdvice` có bắt được không?"
  options:
    - "Có, advice bắt mọi exception phát sinh trong request"
    - "Không, filter chạy trước `DispatcherServlet` nên advice không thấy lỗi"
    - "Có, nhưng chỉ khi filter được đánh dấu `@Component`"
    - "Không, vì advice chỉ bắt được checked exception"
  answer: 1
  why: "`@ControllerAdvice` chạy trong `HandlerExceptionResolver` của `DispatcherServlet`, còn filter nằm ngoài nó. Lỗi trong filter phải tự ghi response hoặc dùng `AuthenticationEntryPoint`."
  wrong:
    - "Advice chỉ thấy exception ném ra bên trong `DispatcherServlet` (controller, interceptor). Filter chạy bên ngoài nó."
    - "`@Component` chỉ đăng ký filter thành bean. Filter vẫn chạy trước `DispatcherServlet`, nên advice vẫn không thấy lỗi."
    - "Advice bắt được cả checked lẫn unchecked exception. Lý do thật là filter nằm ngoài `DispatcherServlet`."
---

## Trả lời ngắn

**Filter** (Servlet API) chạy **trước `DispatcherServlet`**; **Interceptor** (Spring MVC) chạy **sau khi đã biết controller nào xử lý**. Exception ném trong filter **không tới `@ControllerAdvice`**.

```mermaid
flowchart TD
  R["Request"] --> F["Filter chain<br/>security, CORS"]
  F --> D["DispatcherServlet"]
  D --> I["Interceptor preHandle"]
  I --> C["Controller"]
  C -->|"exception ở đây"| A["@ControllerAdvice"]
  F -->|"exception ở đây"| X["Không tới advice"]
```




**3 ý phải nói:**

1. Filter: security, CORS, correlation id.
2. Interceptor biết controller nào sẽ chạy.
3. Lỗi trong filter không tới advice.

## 1. Hai thứ khác nhau thế nào?

Giống bảo vệ ở cổng toà nhà (filter) và lễ tân ở từng phòng (interceptor): bảo vệ không biết bạn tới phòng nào, lễ tân thì biết.

| | Filter | HandlerInterceptor |
|---|---|---|
| Tầng | Servlet | Spring MVC |
| Biết controller | Không | Có |
| Hook | `doFilter` | `preHandle`, `postHandle`, `afterCompletion` |

## 2. Lỗi trong filter thì ai xử lý?

`@ControllerAdvice` chỉ bắt lỗi từ controller trong `DispatcherServlet`. Với Spring Security, lỗi đi qua:

- **401** (chưa xác thực): `AuthenticationEntryPoint`.
- **403** (không có quyền): `AccessDeniedHandler`.

## 3. Vì sao `@PreAuthorize` lại trả 500?

`@PreAuthorize` chạy **bên trong controller**, nên `AccessDeniedException` đi vào advice; một handler `Exception` chung bắt luôn và trả 500. Thêm handler riêng:

```java
@ExceptionHandler(AccessDeniedException.class)
ProblemDetail forbidden() { return ProblemDetail.forStatus(HttpStatus.FORBIDDEN); }
```

## Câu hỏi nối tiếp

- **Tránh filter chạy hai lần?** Kế thừa `OncePerRequestFilter`.
- **Đặt thứ tự filter?** `@Order` hoặc `FilterRegistrationBean`.
- **Bẫy:** "`@ControllerAdvice` bắt mọi exception trong app." Nó chỉ bắt lỗi trong `DispatcherServlet`.
