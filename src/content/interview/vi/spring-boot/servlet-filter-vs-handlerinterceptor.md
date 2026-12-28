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

Filter thuộc Servlet API, chạy trước `DispatcherServlet`. Interceptor thuộc Spring MVC, chạy khi đã biết controller. Exception ném trong filter không tới `@ControllerAdvice`.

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

## 1. Exception trong filter không tới `@ControllerAdvice`

Token hết hạn, filter kiểm JWT ném `InvalidTokenException`, client nhận về lỗi 500 dù `@RestControllerAdvice` có sẵn handler cho đúng exception này. `DispatcherServlet` mới là nơi gọi advice, còn filter đứng trước nó. Advice chỉ nhận lỗi phát sinh bên trong, từ controller và interceptor.

Với Spring Security, `AuthenticationEntryPoint` ghi response 401 và `AccessDeniedHandler` ghi 403. Filter JWT tự viết nên bắt exception rồi gọi `AuthenticationEntryPoint`.

## 2. Interceptor đọc được method của controller

`preHandle` nhận tham số `handler` cho biết method nào sắp chạy, nên đọc được annotation trên đó. Sau controller còn có `postHandle` và `afterCompletion`. Filter chỉ có `doFilter`, nhưng chặn được cả request không vào Spring MVC. Việc chung cho mọi request thì viết filter, việc phụ thuộc controller thì viết interceptor.

## 3. `@PreAuthorize` trả 500 vì handler `Exception` chung

`@PreAuthorize` kiểm quyền lúc gọi method, tức là đã ở trong `DispatcherServlet`. `AccessDeniedException` vì thế vào advice và bị handler `Exception` chung đổi thành 500. Thêm handler riêng:

```java
@ExceptionHandler(AccessDeniedException.class)
ProblemDetail forbidden() { return ProblemDetail.forStatus(HttpStatus.FORBIDDEN); }
```

## Câu hỏi nối tiếp

- **Tránh filter chạy hai lần?** Kế thừa `OncePerRequestFilter`.
- **Đặt thứ tự filter?** `@Order` hoặc `FilterRegistrationBean`.
- **Bẫy:** Tin rằng `@ControllerAdvice` lo hết lỗi của app. Lỗi từ filter sẽ có định dạng khác, và client phải xử lý hai kiểu response lỗi.
