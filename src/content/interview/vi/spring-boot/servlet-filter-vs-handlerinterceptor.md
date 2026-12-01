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
---

## Trả lời ngắn

**Filter** (Servlet API) bọc request **trước `DispatcherServlet`**; **Interceptor** (Spring MVC) chạy **sau khi đã biết handler**. Exception ném trong filter **không tới `@ControllerAdvice`**.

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

1. **Filter** ở tầng servlet, không biết handler: security, CORS, nén, correlation id.
2. **Interceptor** ở tầng MVC, biết controller: `preHandle` / `postHandle` / `afterCompletion`.
3. Lỗi trong filter dùng **`AuthenticationEntryPoint` / `AccessDeniedHandler`**; handler `Exception` chung có thể **nuốt 403 thành 500**.

## 1. Hai thứ khác nhau thế nào?

| Tiêu chí | Filter | HandlerInterceptor |
|---|---|---|
| Tầng | Servlet container | Spring MVC |
| Biết handler/annotation | Không | Có (`HandlerMethod`) |
| Thay request/response | Có (bọc wrapper) | Hạn chế |
| Hook | `doFilter` | `preHandle`, `postHandle`, `afterCompletion` |
| Áp cho static/error | Có | Chỉ request qua MVC |

## 2. Lỗi trong filter thì ai xử lý?

`@ControllerAdvice` chỉ bắt exception từ handler bên trong `DispatcherServlet`. Với Spring Security, `ExceptionTranslationFilter` chuyển lỗi thành:

- **401** (chưa xác thực, thiếu hoặc sai token): qua `AuthenticationEntryPoint`.
- **403** (biết bạn là ai nhưng không có quyền): qua `AccessDeniedHandler`.

Lỗi thoát hết thì Boot chuyển sang `/error` (`BasicErrorController`): vẫn ra JSON nhưng khác format của bạn.

## 3. Vì sao `@PreAuthorize` trả 500 thay vì 403?

`@PreAuthorize` chạy trong **method interceptor**, tức bên trong controller. `AccessDeniedException` vì vậy đi vào `@ControllerAdvice`, và handler chung `@ExceptionHandler(Exception.class)` bắt luôn, trả 500.

```java
@ExceptionHandler(AccessDeniedException.class)
ProblemDetail forbidden(AccessDeniedException e) {
    return ProblemDetail.forStatus(HttpStatus.FORBIDDEN);   // 403 thay vì 500
}
```

Hoặc rethrow để Spring Security tự xử lý.

## Câu hỏi nối tiếp

- **Đặt thứ tự filter?** `@Order` hoặc `FilterRegistrationBean`; filter correlation id nên đứng đầu.
- **Tránh filter chạy hai lần khi forward/error dispatch?** Kế thừa `OncePerRequestFilter`.
- **Muốn lỗi trong filter cùng format JSON?** Cho `AuthenticationEntryPoint` dùng chung builder với advice, hoặc inject `HandlerExceptionResolver` vào filter để uỷ quyền.
- **Bẫy:** "`@ControllerAdvice` bắt mọi exception trong app." Nó chỉ bắt exception từ handler trong `DispatcherServlet`.
