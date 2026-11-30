---
title: "Servlet filter và HandlerInterceptor khác nhau thế nào? Exception ném trong filter có tới @ControllerAdvice không?"
level: mid
access: pro
order: 260
subtopic: web-mvc
tags: [filter, interceptor, spring-security, error-handling]
posts: [spring-mvc-dispatcherservlet-va-view, xu-ly-loi-spring-boot, loi-thuong-gap-spring-boot-va-cach-debug]
related: [spring-mvc-dispatcherservlet-request-flow, spring-restcontrolleradvice-exception-handling, spring-api-error-response-design]
---

## Trả lời ngắn

**Filter** thuộc Servlet API, bọc mọi request **trước khi tới `DispatcherServlet`**: hợp cho security, CORS, nén, correlation id. **Interceptor** thuộc Spring MVC, chạy **sau khi đã biết handler**: hợp cho logic cần biết controller hay annotation. Exception ném trong filter **không tới `@ControllerAdvice`**, vì nó xảy ra ngoài `DispatcherServlet`.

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

## Tóm tắt

- Filter: tầng servlet, trước `DispatcherServlet`, không biết handler.
- Interceptor: tầng MVC, biết handler, có `preHandle`/`postHandle`/`afterCompletion`.
- Lỗi trong filter không tới `@ControllerAdvice`; dùng `AuthenticationEntryPoint`/`AccessDeniedHandler`.
- Handler `Exception` chung có thể nuốt 403 thành 500.

## Câu hỏi nối tiếp

- **Đặt thứ tự filter?** `@Order` hoặc `FilterRegistrationBean`; filter correlation id nên đứng đầu.
- **Tránh filter chạy hai lần khi forward/error dispatch?** Kế thừa `OncePerRequestFilter`.
- **Muốn lỗi trong filter cùng format JSON?** Cho `AuthenticationEntryPoint` dùng chung builder với advice, hoặc inject `HandlerExceptionResolver` vào filter để uỷ quyền.
- **Bẫy:** "`@ControllerAdvice` bắt mọi exception trong app." Nó chỉ bắt exception từ handler trong `DispatcherServlet`.
