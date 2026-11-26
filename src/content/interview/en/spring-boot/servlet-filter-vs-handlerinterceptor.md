---
title: "How do a servlet filter and a HandlerInterceptor differ? Does an exception in a filter reach @ControllerAdvice?"
level: mid
access: pro
order: 160
tags: [filter, interceptor, spring-security, error-handling]
posts: [spring-mvc-dispatcherservlet-va-view, xu-ly-loi-spring-boot, loi-thuong-gap-spring-boot-va-cach-debug]
related: [spring-mvc-dispatcherservlet-request-flow, spring-restcontrolleradvice-exception-handling, spring-api-error-response-design]
---

## Short answer

A filter belongs to the Servlet API and wraps every request before it reaches the `DispatcherServlet`, working on the raw request/response: good for security, CORS, compression, correlation IDs. An interceptor belongs to Spring MVC and runs once the handler is known: good for logic that needs the controller or its annotations. Exceptions thrown in a filter (including Spring Security) do not reach `@ControllerAdvice`, because they happen outside the `DispatcherServlet`; handle them with an `AuthenticationEntryPoint` (401), an `AccessDeniedHandler` (403) or a dedicated error-handling filter.

## Deep dive

| | Filter | HandlerInterceptor |
|---|---|---|
| Layer | Servlet container | Spring MVC |
| Knows handler/annotations | No | Yes (`HandlerMethod`) |
| Can replace request/response | Yes (wrappers) | Limited |
| Hooks | `doFilter` | `preHandle`, `postHandle`, `afterCompletion` |
| Applies to static/error | Yes | Only requests going through MVC |

401 means not authenticated (missing/invalid token); 403 means we know who you are but you lack permission. In Spring Security, filter-level failures are converted to 401/403 by `ExceptionTranslationFilter`.

A common trap: an endpoint with `@PreAuthorize` returns 500 instead of 403. Reason: `@PreAuthorize` is checked by a method interceptor, i.e. inside the controller call, so the `AccessDeniedException` flows into `@ControllerAdvice`. If the advice has a catch-all `@ExceptionHandler(Exception.class)`, it grabs it and returns 500. Fix: add a specific handler for `AccessDeniedException`/`AuthenticationException` that returns the right status, or rethrow so Security handles it.

```java
@ExceptionHandler(AccessDeniedException.class)
ProblemDetail forbidden(AccessDeniedException e) {
    return ProblemDetail.forStatus(HttpStatus.FORBIDDEN);
}
```

To give filter errors the same JSON format, have the `AuthenticationEntryPoint` share the advice's error builder, or inject a `HandlerExceptionResolver` into the filter and delegate to it.

## Tips & follow-ups

- Follow-up: filter order is set with `@Order` or `FilterRegistrationBean`; a correlation-ID filter should go first.
- Scoring point: `OncePerRequestFilter` avoids running twice on forward/error dispatches.
- When an exception escapes everything, Boot forwards to `/error` (`BasicErrorController`), so you still get JSON, just not in your format.
- **Common misconception:** "@ControllerAdvice catches every exception in the app". It only catches exceptions from handlers inside the `DispatcherServlet`.
