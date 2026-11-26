---
title: "Servlet filter và HandlerInterceptor khác nhau thế nào? Exception ném trong filter có tới @ControllerAdvice không?"
level: mid
access: pro
order: 160
tags: [filter, interceptor, spring-security, error-handling]
posts: [spring-mvc-dispatcherservlet-va-view, xu-ly-loi-spring-boot, loi-thuong-gap-spring-boot-va-cach-debug]
related: [spring-mvc-dispatcherservlet-request-flow, spring-restcontrolleradvice-exception-handling, spring-api-error-response-design]
---

## Trả lời ngắn

Filter thuộc Servlet API, bọc quanh mọi request trước khi tới `DispatcherServlet`, làm việc với request/response thô: hợp cho security, CORS, nén, correlation id. Interceptor thuộc Spring MVC, chạy sau khi đã biết handler nào xử lý: hợp cho logic cần biết controller/annotation. Exception ném trong filter (kể cả Spring Security) không tới `@ControllerAdvice`, vì nó xảy ra ngoài `DispatcherServlet`; phải xử lý bằng `AuthenticationEntryPoint` (401), `AccessDeniedHandler` (403) hoặc một filter bắt lỗi riêng.

## Giải thích sâu

| | Filter | HandlerInterceptor |
|---|---|---|
| Tầng | Servlet container | Spring MVC |
| Biết handler/annotation | Không | Có (`HandlerMethod`) |
| Thay được request/response | Có (wrapper) | Hạn chế |
| Hook | `doFilter` | `preHandle`, `postHandle`, `afterCompletion` |
| Áp dụng cho static/error | Có | Chỉ request qua MVC |

401 nghĩa là chưa xác thực (thiếu/sai token), 403 nghĩa là đã biết bạn là ai nhưng không có quyền. Trong Spring Security, lỗi ở filter được `ExceptionTranslationFilter` chuyển thành 401/403.

Bẫy phổ biến: endpoint có `@PreAuthorize` trả 500 thay vì 403. Lý do: kiểm tra `@PreAuthorize` chạy trong method interceptor, tức là bên trong controller, nên `AccessDeniedException` đi vào `@ControllerAdvice`. Nếu advice có handler `@ExceptionHandler(Exception.class)` chung, nó bắt luôn và trả 500. Sửa: thêm handler riêng cho `AccessDeniedException`/`AuthenticationException` trả đúng status, hoặc rethrow để Security xử lý.

```java
@ExceptionHandler(AccessDeniedException.class)
ProblemDetail forbidden(AccessDeniedException e) {
    return ProblemDetail.forStatus(HttpStatus.FORBIDDEN);
}
```

Muốn lỗi trong filter có cùng format JSON, cho `AuthenticationEntryPoint` dùng chung builder với advice, hoặc dùng `HandlerExceptionResolver` inject vào filter để ủy quyền.

## Mẹo trả lời / Câu hỏi nối tiếp

- Nối tiếp: thứ tự filter đặt bằng `@Order` hoặc `FilterRegistrationBean`; filter correlation id nên đứng đầu.
- Ý ghi điểm: `OncePerRequestFilter` tránh chạy hai lần khi forward/error dispatch.
- Khi exception thoát hết, Boot chuyển sang `/error` (`BasicErrorController`), nên vẫn có JSON nhưng khác format của bạn.
- **Hiểu lầm thường gặp:** "@ControllerAdvice bắt mọi exception trong app". Nó chỉ bắt exception từ handler trong `DispatcherServlet`.
