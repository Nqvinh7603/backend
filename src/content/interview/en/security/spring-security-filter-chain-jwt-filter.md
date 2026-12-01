---
title: "How does the Spring Security filter chain work, and why can't @RestControllerAdvice catch token errors?"
level: mid
access: pro
order: 410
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
---

## Short answer

A request goes through **`DelegatingFilterProxy` → `FilterChainProxy` → the matching `SecurityFilterChain`** and runs every security filter **before reaching `DispatcherServlet`**. Token errors happen in a filter, so **`@RestControllerAdvice` never sees them**; handle them with **`AuthenticationEntryPoint`** and **`AccessDeniedHandler`**.

```mermaid
flowchart TD
  C["Servlet container"] --> P["DelegatingFilterProxy<br/>→ FilterChainProxy"]
  P --> S["SecurityFilterChain matching URL"]
  S --> F["CORS, CSRF, Bearer token"]
  F --> X["ExceptionTranslationFilter<br/>AuthorizationFilter"]
  X --> D["DispatcherServlet<br/>@RestControllerAdvice here"]
```

**3 points to say:**

1. Errors in a filter **never reach Spring MVC**: 401 via `AuthenticationEntryPoint`, 403 via `AccessDeniedHandler`.
2. `@ExceptionHandler(Exception.class)` swallows the **`AccessDeniedException`** from `@PreAuthorize` and returns **500**: catch specific types or rethrow.
3. Prefer **`oauth2ResourceServer().jwt()`** over a hand-written JWT filter; a filter marked **`@Component`** gets registered **twice**.

## 1. What does an API chain look like?

```java
@Bean
SecurityFilterChain api(HttpSecurity http) throws Exception {
    return http.securityMatcher("/api/**")
        .csrf(c -> c.disable())
        .sessionManagement(s -> s.sessionCreationPolicy(STATELESS))
        .authorizeHttpRequests(a -> a.requestMatchers("/api/public/**").permitAll()
                                     .anyRequest().authenticated())
        .oauth2ResourceServer(o -> o.jwt(Customizer.withDefaults())
                                    .authenticationEntryPoint(problemEntryPoint))   // 401
        .exceptionHandling(e -> e.accessDeniedHandler(problemDeniedHandler))        // 403
        .build();
}
```

## 2. Why do users without permission get a 500?

`@PreAuthorize` throws `AccessDeniedException` **inside the controller/service**, already inside Spring MVC. A catch-all `@ExceptionHandler(Exception.class)` grabs it and returns 500, instead of letting it rise to `ExceptionTranslationFilter` as a 403. **Fix**: catch specific types, or rethrow `AccessDeniedException`/`AuthenticationException`.

## 3. Reviewing a hand-written `JwtAuthenticationFilter`?

The filter `extends OncePerRequestFilter`, is a `@Component`, loads the user from the DB on every request and uses `@Lazy` to break a dependency cycle:

- **`@Component` registers it twice**: once in the servlet container (running even for `permitAll`) and once in the security chain. Drop `@Component` or use `FilterRegistrationBean.setEnabled(false)`.
- **`@Lazy` hides a design problem**: move `JwtDecoder`/`PasswordEncoder` into their own config.
- **A DB query per request** throws away JWT's benefit: build the `Authentication` from claims or a cache.
- **Best**: use the built-in `oauth2ResourceServer().jwt()`, which already checks signature, `exp`, `nbf` and handles errors per RFC 6750.

## Follow-up questions

- **Several `SecurityFilterChain`s?** `securityMatcher` + `@Order`; the first matching chain wins.
- **Debugging which filter rejected a request?** `logging.level.org.springframework.security=TRACE`.
- **Losing the user under `@Async` or virtual threads?** `SecurityContextHolder` uses a ThreadLocal; propagate the context.
- **Trap:** "`permitAll()` means authentication filters don't run." They still run; a bad token can still get a 401.
