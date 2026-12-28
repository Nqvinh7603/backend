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

A request goes through the whole security filter chain before it reaches `DispatcherServlet`. A bad token is rejected inside a filter, so `@RestControllerAdvice` never sees it.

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

## 1. `@RestControllerAdvice` can't catch JWT errors thrown in a filter

Call the API with an expired token and you get a 401 with an empty body, even though your advice has an error JSON ready. `DelegatingFilterProxy` hands the request to `FilterChainProxy`, which picks the `SecurityFilterChain` matching the URL, and the filter that reads the Bearer token rejects it right there. `DispatcherServlet` sits behind the whole chain, and advice only hears about errors from that point inwards.

## 2. Return the error JSON from `AuthenticationEntryPoint`

```java
http.oauth2ResourceServer(o -> o.jwt(Customizer.withDefaults())
        .authenticationEntryPoint(entryPoint))                      // bad or expired token
    .exceptionHandling(e -> e.authenticationEntryPoint(entryPoint)  // no token sent
        .accessDeniedHandler(denied));                              // lacks permission
```

Set the entry point in both places. With only `exceptionHandling`, an expired token still returns an empty body, because the filter that reads the token uses its own entry point.

## 3. `@PreAuthorize` returns 500 instead of 403 because of a generic `Exception` handler

`@PreAuthorize` throws `AccessDeniedException` once the request is already inside `DispatcherServlet`, so this time the advice does catch it, and an `@ExceptionHandler(Exception.class)` returns 500. Add a separate handler for `AccessDeniedException` that rethrows it, and the filter chain answers 403.

## 4. Common mistakes in a hand-written JWT filter

Put `@Component` on the filter and Spring Boot registers it a second time with the servlet container, outside the security chain. Hand-written code also tends to forget `exp` and `aud`, or swallows an exception and lets the request through.

## Follow-up questions

- **Separate chains for API and web?** Declare several `SecurityFilterChain`s with `securityMatcher` and `@Order`.
- **Seeing which filters run?** Turn on DEBUG logging for `org.springframework.security`.
- **Trap:** Adding `@ExceptionHandler(JwtException.class)` and calling it done. That method never runs when the filter rejects a token, and clients still get an empty body.
