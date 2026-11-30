---
title: "How do a servlet filter and a HandlerInterceptor differ? Does an exception in a filter reach @ControllerAdvice?"
level: mid
access: pro
order: 260
subtopic: web-mvc
tags: [filter, interceptor, spring-security, error-handling]
posts: [spring-mvc-dispatcherservlet-va-view, xu-ly-loi-spring-boot, loi-thuong-gap-spring-boot-va-cach-debug]
related: [spring-mvc-dispatcherservlet-request-flow, spring-restcontrolleradvice-exception-handling, spring-api-error-response-design]
---

## Short answer

A **filter** belongs to the Servlet API and wraps every request **before it reaches `DispatcherServlet`**: good for security, CORS, compression, correlation ids. An **interceptor** belongs to Spring MVC and runs **once the handler is known**: good for logic that needs the controller or its annotations. An exception thrown in a filter **does not reach `@ControllerAdvice`**, because it happens outside `DispatcherServlet`.

## 1. How do they differ?

| Criterion | Filter | HandlerInterceptor |
|---|---|---|
| Layer | Servlet container | Spring MVC |
| Knows handler/annotations | No | Yes (`HandlerMethod`) |
| Can replace request/response | Yes (wrappers) | Limited |
| Hooks | `doFilter` | `preHandle`, `postHandle`, `afterCompletion` |
| Applies to static/error | Yes | Only requests through MVC |

## 2. Who handles errors in a filter?

`@ControllerAdvice` only catches exceptions from handlers inside `DispatcherServlet`. In Spring Security, `ExceptionTranslationFilter` turns errors into:

- **401** (not authenticated, missing or bad token): through the `AuthenticationEntryPoint`.
- **403** (we know who you are, but you lack permission): through the `AccessDeniedHandler`.

If an exception escapes everything, Boot forwards to `/error` (`BasicErrorController`): you still get JSON, but not your format.

## 3. Why does `@PreAuthorize` return 500 instead of 403?

`@PreAuthorize` runs in a **method interceptor**, that is, inside the controller. So the `AccessDeniedException` goes into `@ControllerAdvice`, and a catch-all `@ExceptionHandler(Exception.class)` grabs it and returns 500.

```java
@ExceptionHandler(AccessDeniedException.class)
ProblemDetail forbidden(AccessDeniedException e) {
    return ProblemDetail.forStatus(HttpStatus.FORBIDDEN);   // 403 instead of 500
}
```

Or rethrow it so Spring Security handles it.

## Summary

- Filter: servlet layer, before `DispatcherServlet`, doesn't know the handler.
- Interceptor: MVC layer, knows the handler, has `preHandle`/`postHandle`/`afterCompletion`.
- Filter errors don't reach `@ControllerAdvice`; use `AuthenticationEntryPoint`/`AccessDeniedHandler`.
- A catch-all `Exception` handler can turn a 403 into a 500.

## Follow-up questions

- **Ordering filters?** `@Order` or `FilterRegistrationBean`; the correlation-id filter should come first.
- **Stop a filter running twice on forward/error dispatch?** Extend `OncePerRequestFilter`.
- **Same JSON format for filter errors?** Have the `AuthenticationEntryPoint` share the advice's error builder, or inject a `HandlerExceptionResolver` into the filter and delegate.
- **Trap:** "`@ControllerAdvice` catches every exception in the app." It only catches exceptions from handlers inside `DispatcherServlet`.
