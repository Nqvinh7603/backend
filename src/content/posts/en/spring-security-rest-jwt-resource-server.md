---
title: "Spring Security for REST APIs: a stateless filter chain, login and JWT with the resource server"
description: "Hands-on Spring Boot 4 / Spring Security 7: a filter chain for a stateless API, password storage with DelegatingPasswordEncoder, a login endpoint with AuthenticationManager, issuing JWTs with NimbusJwtEncoder, validating them with the resource server, mapping a roles claim to ROLE_, JSON 401/403 and CORS for an SPA."
date: 2026-11-18
area: security
level: senior
access: pro
kind: practice
series: backend-fundamentals
tags: [spring-security, jwt, oauth2-resource-server, filter-chain, bcrypt, cors]
---

> **Spring Security for REST APIs** series: **1. JWT with the resource server** · [2. Refresh tokens and authorization](/en/posts/refresh-token-xoay-vong-va-phan-quyen-spring)

JWT, sessions and token pitfalls are covered in [authentication: session cookies and JWT](/en/posts/xac-thuc-session-cookie-va-jwt); this post is the hands-on part on Spring Boot 4 and Spring Security 7. By the end you can configure a stateless API yourself: login returns an access token, every later request carries `Authorization: Bearer`, and 401/403 come back as proper JSON. All code comes from a lab whose tests were run (JDK 21, Boot 4.0.3).

:::summary
```mermaid
flowchart LR
  R["Request + Bearer"] --> B["BearerTokenAuthenticationFilter"]
  B --> E["ExceptionTranslationFilter<br/>401 / 403"]
  E --> A["AuthorizationFilter"]
  A --> D["Controller"]
```

- A stateless API is its own `SecurityFilterChain` for `/api/**`: `STATELESS`, CSRF off because the token travels in a **header**, not a cookie.
- Don't write your own JWT filter: use `oauth2ResourceServer().jwt()`.
- The `JwtDecoder` must **pin the algorithm**, check `iss`, and use an HMAC key of **≥ 256 bits**.
- A `roles` claim needs a `JwtAuthenticationConverter` (prefix `ROLE_`) for `hasRole` to work.
- 401/403 happen in filters, **before** `@RestControllerAdvice`: write them with `AuthenticationEntryPoint` and `AccessDeniedHandler`.

**Read on if:** you are about to review AI-written Spring Security config for a REST API.
:::

::::sheet
### Filter chain for a stateless API
Spring Security is a chain of servlet filters running **before** `DispatcherServlet`. The API gets its own chain for `/api/**`: no session, no CSRF, authenticated by **bearer token**.

```mermaid
flowchart TD
  R["Request"] --> B["BearerTokenAuthenticationFilter"]
  B --> E["ExceptionTranslationFilter"]
  E --> A["AuthorizationFilter"]
  A --> D["DispatcherServlet, controller"]
  B -.->|"bad token"| P1["401"]
  A -.->|"missing permission"| P3["403"]
```

### Configuring the chain
Don't write your own JWT filter: use **`oauth2ResourceServer().jwt()`**. The chain ends with `denyAll()`: an endpoint missing its rule returns 403 instead of being wide open.

```java
http.securityMatcher("/api/**")
  .csrf(c -> c.disable())   // token in a header
  .sessionManagement(s -> s
    .sessionCreationPolicy(STATELESS))
  .oauth2ResourceServer(rs -> rs.jwt(...))
  .authorizeHttpRequests(a -> a
    .anyRequest().denyAll());
```

### Login and signing tokens
The controller never compares passwords itself: **`AuthenticationManager`** checks via `DaoAuthenticationProvider`, then `NimbusJwtEncoder` signs an HS256 access token.

- Passwords: `DelegatingPasswordEncoder`, `{bcrypt}` hashes
- Wrong email or wrong password: identical error
- A JWT is signed, **not encrypted**: no sensitive data
- Many services, SSO, MFA: an IdP with RS256 + JWKS

### JwtDecoder and the roles claim
The decoder must **pin the algorithm**, check `iss`, and use an HMAC key ≥ 256 bits. By default `scope` becomes `SCOPE_xxx`; for `hasRole`, remap with `JwtAuthenticationConverter`.

| Claim in token | Authority |
| --- | --- |
| `scope: "read"` (default) | `SCOPE_read` |
| `roles: ["HR"]` + converter | `ROLE_HR` |

### 401, 403 and CORS
Auth errors happen inside filters, so **`@RestControllerAdvice` never sees them**. An SPA on another origin needs CORS for that exact origin; keep the access token in JS memory.

| Job | Who does it |
| --- | --- |
| 401 as JSON | `AuthenticationEntryPoint` |
| 403 as JSON | `AccessDeniedHandler` |
| Send the refresh cookie | `allowCredentials(true)` |

### Remember
- Disabling CSRF is safe only because the token rides in a header.
- A resource server checks tokens; an authorization server issues them.
- Don't stuff the whole permission list into the token.
- `FilterSecurityInterceptor` was replaced by `AuthorizationFilter`.
### Interview points
- Why can't advice catch an expired token? → It fails in a filter, before the controller.
- What must a production JwtDecoder check? → Pinned algorithm, signature, `iss`, expiry.
- When is self-issued HS256 enough? → A single API; many services need an IdP.
### Common mistakes
- Writing your own `JwtAuthenticationFilter` instead of using the resource server.
- Putting roles in the `scope` claim, mixing delegated client rights with roles.
- Storing the access token in `localStorage`, readable by XSS.
::::

## 1. The problem

An AI writes a `OncePerRequestFilter` that parses JWTs itself and "trusts" the `alg` header. A token edited to `alg: none` calls `GET /api/v1/users` and leaks **the whole employee list**. Tests only cover valid tokens, so they stay green.

## 2. Key idea

The filter chain is the security desk at the building's door; the controller is an office inside. Someone stopped at the door never meets the receptionist inside, so `@RestControllerAdvice` never sees a 401/403.

| Filter | Job |
| --- | --- |
| **`BearerTokenAuthenticationFilter`** | reads the token from the header, calls `JwtDecoder`, puts the `Authentication` into the `SecurityContext` |
| **`ExceptionTranslationFilter`** | unauthenticated → 401, missing permission → 403 |
| **`AuthorizationFilter`** | checks `authorizeHttpRequests` rules (replaces the old `FilterSecurityInterceptor`) |

### 2.1 Who issues tokens?

| Choice | Use when | Don't use when |
| --- | --- | --- |
| Your own HS256 JWTs + resource server | one API, your own frontend | many services: whoever holds the secret can sign tokens |
| External IdP (Keycloak, Auth0) + RS256/JWKS | many services, SSO, MFA | a small app with nobody to run an IdP |
| Spring Authorization Server | you are an OAuth2 provider for third parties | you only need login for your own app |

### 2.2 What must the decoder check?

| Check | Prevents |
| --- | --- |
| **Pinned algorithm** | switching `alg` to `none` or RS256 → HS256 |
| **`iss`** (and `aud` with several APIs) | tokens from another system |
| **Key ≥ 256 bits** | a "123456" secret brute-forced offline from one token |

- A JWT is **signed**, not encrypted: anyone can read the payload. Keep PII out of claims.
- Turning CSRF off is safe only while the access token is in a header. Move it to a cookie and CSRF comes back.
- Login: `AuthenticationManager` + `DaoAuthenticationProvider` checks the password (`DelegatingPasswordEncoder`; BCrypt reads only the first 72 bytes), then signs a 15-minute access token.
- Keep the access token in JS **memory**, not `localStorage`; the refresh token goes in an `HttpOnly` cookie.

## 3. In Java

```java
@Bean
SecurityFilterChain api(HttpSecurity http, ProblemJsonSecurityHandlers problems) throws Exception {
    http.securityMatcher("/api/**")
        .csrf(csrf -> csrf.disable())                  // token in a header, not a cookie
        .cors(Customizer.withDefaults())               // preflight OPTIONS passes first
        .sessionManagement(s -> s.sessionCreationPolicy(SessionCreationPolicy.STATELESS))
        .authorizeHttpRequests(a -> a
            .requestMatchers("/api/v1/auth/**").permitAll()
            .requestMatchers("/api/v1/users/**").hasRole("HR")
            .anyRequest().denyAll())                   // forgot a rule -> 403
        .oauth2ResourceServer(o -> o
            .jwt(j -> j.jwtAuthenticationConverter(rolesConverter())) // "roles":["HR"] -> ROLE_HR
            .authenticationEntryPoint(problems).accessDeniedHandler(problems))
        .exceptionHandling(e -> e.authenticationEntryPoint(problems).accessDeniedHandler(problems));
    return http.build();
}
// no token -> 401 + WWW-Authenticate: Bearer; token with 2 chars changed -> 401
```

Decoder: `NimbusJwtDecoder.withSecretKey(key).macAlgorithm(MacAlgorithm.HS256).build()`, plus an `iss` validator. Other languages: Node.js uses `jose` with `algorithms: ["HS256"]`; Go uses `golang-jwt` with `WithValidMethods`.

::::deep[Spring Security 7: `FACTOR_*` authorities]
Since Security 7 (Boot 4), each authentication method adds a "factor" authority: password login adds `FACTOR_PASSWORD`, bearer tokens add `FACTOR_BEARER`. It's the groundwork for MFA.

When signing a token, don't dump all of `getAuthorities()` into the `roles` claim, or the token carries `FACTOR_PASSWORD`. Keep only authorities starting with `ROLE_`. Identity comes from `authentication.getName()`; there is no `getEmail()`.
::::

## 4. Working with AI

**Give the AI:** integration tests for expired tokens (inject a `Clock`), `alg: none`, a foreign issuer, wrong passwords.

**Check in AI-written code:**

- [ ] No `OncePerRequestFilter` parsing JWTs by hand.
- [ ] The decoder pins the algorithm and checks `iss`; the secret comes from the environment, ≥ 32 bytes.
- [ ] Claims hold only `sub`, `roles` and lifetimes; no passwords, no PII.
- [ ] The chain ends with `anyRequest().denyAll()` or `authenticated()`.
- [ ] 401/403 return ProblemDetail via the entry point and access denied handler, including inside `oauth2ResourceServer`.

## 5. Exercises

### Exercise 1: Roles ignored

The token has `"roles": ["HR"]`, the endpoint uses `hasRole("HR")`, yet every request gets 403. The AI suggests changing the claim to `"scope": "HR"` and using `hasAuthority("SCOPE_HR")`. How do you fix it?

::::deep[Solution to Exercise 1]
By default the resource server reads only `scope`/`scp` and adds the `SCOPE_` prefix, so `roles` is ignored. The AI's fix works but mixes concepts: a **scope** is what a user delegates to a client, a **role** is what the user may do. With a real IdP, `SCOPE_HR` gets mixed up with real scopes.

Fix: a `JwtGrantedAuthoritiesConverter` with `setAuthoritiesClaimName("roles")` and `setAuthorityPrefix("ROLE_")`, wired through a `JwtAuthenticationConverter`.
::::

### Exercise 2: 401 without JSON

The team writes a `@RestControllerAdvice` catching `AuthenticationException` to return JSON. Calling the API with no token still returns the default body, not a ProblemDetail. Why, and how do you fix it?

::::deep[Solution to Exercise 2]
Authentication errors happen in filters, before the `DispatcherServlet`, so the controller advice never sees them. Write an `AuthenticationEntryPoint` (401, header `WWW-Authenticate: Bearer`) and an `AccessDeniedHandler` (403) that return `application/problem+json`. Attach them to both `oauth2ResourceServer(...)` (bad token) and `exceptionHandling(...)` (no token). Don't put the detailed reason (expired, bad signature) in the body; server logs are enough.
::::

## Summary

- A separate chain for `/api/**`: stateless, CSRF off only because the token is in a header.
- Use `oauth2ResourceServer().jwt()`, never a hand-written filter.
- Decoder: pinned algorithm, `iss` check, key ≥ 256 bits.
- A `roles` claim needs a `JwtAuthenticationConverter`.
- 401/403 belong in the entry point and access denied handler, not in controller advice.

Read more: [Authentication: sessions, cookies and JWT](/en/posts/xac-thuc-session-cookie-va-jwt).

## Useful phrases for interviews

- "Every API request goes through the security filter chain before it reaches a controller."
- "Our API is a resource server: it validates tokens but never issues them."
- "We disabled CSRF on that chain because the credential is a bearer header, not a cookie."
- "The decoder pins HS256 and validates the issuer, so the alg-none trick doesn't work."
- "With HS256 the verifying key is also a signing key, which is why we'd move to RS256 and JWKS for several services."
- "By default the resource server maps scope to SCOPE_ authorities, so we configured a converter for our roles claim."
- "Filter-level errors never reach the controller advice, so 401 and 403 are written by the entry point and the access-denied handler."
- "We end the rules with denyAll, so a forgotten endpoint is closed, not open."
- "The access token stays in memory; the refresh token sits in an HttpOnly cookie."
