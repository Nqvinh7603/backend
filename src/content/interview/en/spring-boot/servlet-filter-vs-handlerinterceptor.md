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
  wrong:
    - "The advice only sees exceptions thrown inside `DispatcherServlet` (controllers, interceptors). A filter runs outside it."
    - "`@Component` only registers the filter as a bean. It still runs before `DispatcherServlet`, so the advice still misses the error."
    - "An advice catches checked and unchecked exceptions alike. The real reason is that the filter sits outside `DispatcherServlet`."
---

## Short answer

A **Filter** (Servlet API) runs **before `DispatcherServlet`**; an **Interceptor** (Spring MVC) runs **once the handling controller is known**. Exceptions thrown in a filter **never reach `@ControllerAdvice`**.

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

1. Filters: security, CORS, correlation id.
2. Interceptors know which controller will run.
3. Filter errors don't reach the advice.

## 1. How do they differ?

Like the building's front-gate guard (filter) and the receptionist at each office (interceptor): the guard doesn't know which office you're visiting, the receptionist does.

| | Filter | HandlerInterceptor |
|---|---|---|
| Layer | Servlet | Spring MVC |
| Knows the controller | No | Yes |
| Hooks | `doFilter` | `preHandle`, `postHandle`, `afterCompletion` |

## 2. Who handles errors in a filter?

`@ControllerAdvice` only catches errors from controllers inside `DispatcherServlet`. With Spring Security, errors go through:

- **401** (not authenticated): `AuthenticationEntryPoint`.
- **403** (not allowed): `AccessDeniedHandler`.

## 3. Why does `@PreAuthorize` return 500?

`@PreAuthorize` runs **inside the controller call**, so `AccessDeniedException` reaches the advice; a generic `Exception` handler catches it and returns 500. Add a dedicated handler:

```java
@ExceptionHandler(AccessDeniedException.class)
ProblemDetail forbidden() { return ProblemDetail.forStatus(HttpStatus.FORBIDDEN); }
```

## Follow-up questions

- **Stop a filter running twice?** Extend `OncePerRequestFilter`.
- **Order filters?** `@Order` or `FilterRegistrationBean`.
- **Trap:** "`@ControllerAdvice` catches every exception in the app." It only catches errors inside `DispatcherServlet`.
