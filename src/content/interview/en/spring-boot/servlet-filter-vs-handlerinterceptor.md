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

A filter belongs to the Servlet API and runs before `DispatcherServlet`. An interceptor belongs to Spring MVC and runs once the controller is known. An exception thrown in a filter never reaches `@ControllerAdvice`.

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

## 1. An exception in a filter never reaches `@ControllerAdvice`

A token has expired, the JWT filter throws `InvalidTokenException`, and the client gets a 500 even though the `@RestControllerAdvice` has a handler for exactly that exception. `DispatcherServlet` is what calls the advice, and the filter sits in front of it. The advice only receives errors raised inside, from controllers and interceptors.

In Spring Security, `AuthenticationEntryPoint` writes the 401 and `AccessDeniedHandler` writes the 403. A custom JWT filter should catch the exception and call the `AuthenticationEntryPoint`.

## 2. An interceptor can read the controller method

`preHandle` receives a `handler` argument that says which method is about to run, so it can read the annotations there. After the controller come `postHandle` and `afterCompletion`. A filter only has `doFilter`, but it also covers requests that never enter Spring MVC. Write a filter for work every request needs, and an interceptor for work that depends on the controller.

## 3. `@PreAuthorize` returns 500 because of a generic `Exception` handler

`@PreAuthorize` checks permission when the method is called, which is already inside `DispatcherServlet`. `AccessDeniedException` therefore reaches the advice, where a generic `Exception` handler turns it into a 500. Add a dedicated handler:

```java
@ExceptionHandler(AccessDeniedException.class)
ProblemDetail forbidden() { return ProblemDetail.forStatus(HttpStatus.FORBIDDEN); }
```

## Follow-up questions

- **Stop a filter running twice?** Extend `OncePerRequestFilter`.
- **Order filters?** `@Order` or `FilterRegistrationBean`.
- **Trap:** Trusting `@ControllerAdvice` with every error in the app. Filter errors come out in a different format, and clients end up handling two kinds of error response.
