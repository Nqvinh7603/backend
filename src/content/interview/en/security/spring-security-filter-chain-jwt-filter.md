---
title: "How does the Spring Security filter chain work, and why can't @RestControllerAdvice catch token errors?"
level: mid
access: pro
order: 430
subtopic: spring-security-oauth
tags: [spring-security, filter-chain, jwt]
posts: [spring-security-rest-jwt-resource-server, refresh-token-xoay-vong-va-phan-quyen-spring]
related: [authentication-vs-authorization-401-403, resource-server-jwt-validation-checklist, rbac-abac-permission-checks, servlet-filter-vs-handlerinterceptor]
quiz:
  question: "An expired JWT is rejected by the security filter, but the `@RestControllerAdvice` handling `JwtException` never runs. Why?"
  options:
    - "The advice lacks a highest-priority `@Order`"
    - "Advice can only catch checked exceptions"
    - "The error happens in a filter, before `DispatcherServlet`, so MVC never sees it"
    - "Spring Security turns every exception into a 500"
  answer: 2
  why: "Security filters run before `DispatcherServlet`, so the exception never reaches Spring MVC. Return 401/403 through `AuthenticationEntryPoint` and `AccessDeniedHandler`."
  wrong:
    - "`@Order` only ranks advices against each other. An exception that never reaches MVC is seen by none of them."
    - "Advice catches checked and unchecked exceptions alike, as long as they are thrown from a controller."
    - "Spring Security turns authentication errors into 401 and access-denied errors into 403, not 500."
---

## Short answer

A request passes **the security filter chain before reaching `DispatcherServlet`**. Token errors happen in a filter, so **`@RestControllerAdvice` never sees them**; respond with **`AuthenticationEntryPoint`** and **`AccessDeniedHandler`**.

```mermaid
flowchart TD
  C["Servlet container"] --> P["DelegatingFilterProxy<br/>→ FilterChainProxy"]
  P --> S["SecurityFilterChain matching URL"]
  S --> F["CORS, CSRF, Bearer token"]
  F --> X["ExceptionTranslationFilter<br/>AuthorizationFilter"]
  X --> D["DispatcherServlet<br/>@RestControllerAdvice here"]
```

**3 points to say:**

1. 401 via the entry point, 403 via the access-denied handler.
2. A catch-all `Exception` handler turns 403 into 500.
3. Prefer `oauth2ResourceServer` over a hand-written filter.

## 1. What does a request pass through?

Like an airport: security screening (filters) comes before the boarding gate (controller). If you're stopped at security, the gate never knows.

- `DelegatingFilterProxy` → `FilterChainProxy` → the `SecurityFilterChain` matching the URL.
- Only after the filters does it reach `DispatcherServlet` and the controller.

```java
http.oauth2ResourceServer(o -> o.jwt(Customizer.withDefaults()))
    .exceptionHandling(e -> e.authenticationEntryPoint(entryPoint).accessDeniedHandler(denied));
```

## 2. Why do users lacking permission get a 500?

`@PreAuthorize` throws `AccessDeniedException` inside the controller; an `@ExceptionHandler(Exception.class)` catches it and returns 500. Catch specific exceptions, or rethrow `AccessDeniedException`.

## 3. Where do hand-written JWT filters go wrong?

- Annotated `@Component`, the filter is registered twice: once in the security chain, once as a servlet filter.
- Forgetting to check `exp`, `aud`, or swallowing exceptions and letting the request through.

## Follow-up questions

- **Separate chains for API and web?** Declare several `SecurityFilterChain`s with `securityMatcher` and `@Order`.
- **Seeing which filters run?** Turn on DEBUG logging for `org.springframework.security`.
- **Trap:** "`@RestControllerAdvice` catches JWT errors." The error happens in a filter, before Spring MVC.
