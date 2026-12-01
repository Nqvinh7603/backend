---
title: "How do a servlet filter and a HandlerInterceptor differ? Does an exception in a filter reach @ControllerAdvice?"
level: mid
access: pro
order: 360
subtopic: web-mvc
tags: [filter, interceptor, spring-security, error-handling]
posts: [spring-mvc-dispatcherservlet-va-view, xu-ly-loi-spring-boot, loi-thuong-gap-spring-boot-va-cach-debug]
related: [spring-mvc-dispatcherservlet-request-flow, spring-restcontrolleradvice-exception-handling, spring-api-error-response-design]
quiz:
  question: "A servlet filter that checks JWTs throws `InvalidTokenException`. Does an `@ExceptionHandler(InvalidTokenException.class)` in a `@RestControllerAdvice` catch it?"
  options:
    - "Yes, the advice catches every exception raised during the request"
    - "No, the filter runs before `DispatcherServlet`, so the advice never sees it"
    - "Yes, but only if the filter is annotated with `@Component`"
    - "No, because an advice only catches checked exceptions"
  answer: 1
  why: "`@ControllerAdvice` runs inside the `DispatcherServlet`'s `HandlerExceptionResolver`, and filters sit outside it. Errors in a filter must write the response themselves or use an `AuthenticationEntryPoint`."
---

## Short answer

A **filter** (Servlet API) wraps the request **before `DispatcherServlet`**; an **interceptor** (Spring MVC) runs **once the handler is known**. An exception thrown in a filter **never reaches `@ControllerAdvice`**.

```mermaid
flowchart TD
  R["Request"] --> F["Filter chain<br/>security, CORS"]
  F --> D["DispatcherServlet"]
  D --> I["Interceptor preHandle"]
  I --> C["Controller"]
  C -->|"exception here"| A["@ControllerAdvice"]
  F -->|"exception here"| X["Never reaches advice"]
```

**3 points to say:**

1. A **filter** sits at the servlet layer and doesn't know the handler: security, CORS, compression, correlation id.
2. An **interceptor** sits in MVC and knows the controller: `preHandle` / `postHandle` / `afterCompletion`.
3. Filter errors go through **`AuthenticationEntryPoint` / `AccessDeniedHandler`**; a catch-all `Exception` handler can **turn a 403 into a 500**.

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

## Follow-up questions

- **Ordering filters?** `@Order` or `FilterRegistrationBean`; the correlation-id filter should come first.
- **Stop a filter running twice on forward/error dispatch?** Extend `OncePerRequestFilter`.
- **Same JSON format for filter errors?** Have the `AuthenticationEntryPoint` share the advice's error builder, or inject a `HandlerExceptionResolver` into the filter and delegate.
- **Trap:** "`@ControllerAdvice` catches every exception in the app." It only catches exceptions from handlers inside `DispatcherServlet`.
