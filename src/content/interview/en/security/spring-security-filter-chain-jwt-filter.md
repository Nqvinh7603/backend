---
title: "How does the Spring Security filter chain work, and why can't @RestControllerAdvice catch token errors?"
level: mid
access: pro
order: 120
tags: [spring-security, filter-chain, jwt]
posts: [spring-security-rest-jwt-resource-server, refresh-token-xoay-vong-va-phan-quyen-spring]
related: [authentication-vs-authorization-401-403, resource-server-jwt-validation-checklist, rbac-abac-permission-checks]
---

## Short answer

The servlet container calls `DelegatingFilterProxy` → `FilterChainProxy`, which picks the `SecurityFilterChain` matching the request and runs its filters (CORS, CSRF, bearer-token authentication, `ExceptionTranslationFilter`, `AuthorizationFilter`) before `DispatcherServlet`. Token errors happen inside a filter, before Spring MVC, so `@RestControllerAdvice` never sees them; handle them with `AuthenticationEntryPoint` and `AccessDeniedHandler`.

## Deep dive

```java
@Bean
SecurityFilterChain api(HttpSecurity http) throws Exception {
    return http.securityMatcher("/api/**")
        .csrf(c -> c.disable())
        .sessionManagement(s -> s.sessionCreationPolicy(STATELESS))
        .authorizeHttpRequests(a -> a.requestMatchers("/api/public/**").permitAll()
                                     .anyRequest().authenticated())
        .oauth2ResourceServer(o -> o.jwt(Customizer.withDefaults())
                                    .authenticationEntryPoint(problemEntryPoint))
        .exceptionHandling(e -> e.accessDeniedHandler(problemDeniedHandler))
        .build();
}
```

### `@ExceptionHandler(Exception.class)` turning 403 into 500

`@PreAuthorize` throws `AccessDeniedException` inside a controller/service — i.e. already inside Spring MVC. A catch-all `Exception` handler grabs it and returns 500 instead of letting it propagate to `ExceptionTranslationFilter` as a 403. Fix: catch specific types, or rethrow `AccessDeniedException`/`AuthenticationException`.

### Reviewing a hand-written `JwtAuthenticationFilter`

The filter `extends OncePerRequestFilter`, is a `@Component`, loads the user from the DB on every request and uses `@Lazy` to break a dependency cycle:

- `@Component` makes Spring Boot register the filter **twice**: once in the servlet container (runs for every request, even `permitAll`) and once in the security chain. Drop `@Component` or disable it via `FilterRegistrationBean.setEnabled(false)`.
- `@Lazy` hides a design issue; move `JwtDecoder`/`PasswordEncoder` beans into a separate config.
- A DB query per request throws away JWT's benefit; build the `Authentication` from claims or a cache.
- Best: use the built-in `oauth2ResourceServer().jwt()`, which already checks the signature, `exp`, `nbf` and handles errors per RFC 6750.

## Tips & follow-ups

- Follow-up: "Multiple `SecurityFilterChain`s?" → use `securityMatcher` + `@Order`; the first matching chain wins.
- Strong point: enable `logging.level.org.springframework.security=TRACE` to see which filter ran and why access was denied.
- Mention `SecurityContextHolder` is ThreadLocal-based — `@Async` or virtual threads need context propagation.
- **Common misconception:** "`permitAll()` means the authentication filter doesn't run" — it still runs; an invalid token can still yield 401.
