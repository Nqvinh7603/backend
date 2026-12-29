---
title: "Spring Security for REST APIs: a stateless filter chain, login and JWT with the resource server"
description: "A hand-written JWT filter trusted a token that said alg none, and the employee list leaked. We rebuild it with the Spring Security 7 resource server: the filter chain, signing a token at login, and returning 401 and 403 as JSON."
date: 2026-11-18
area: security
level: senior
access: pro
kind: practice
series: backend-fundamentals
tags: [spring-security, jwt, oauth2-resource-server, filter-chain, bcrypt, cors]
---

> **Spring Security for REST APIs** series: **1. JWT with the resource server** · [2. Refresh tokens and authorization](/en/posts/refresh-token-xoay-vong-va-phan-quyen-spring)

:::summary
For an API with bearer tokens, let Spring Security's `oauth2ResourceServer().jwt()` check them and don't write your own filter. The `JwtDecoder` has to pin the algorithm and check `iss`, and a `roles` claim needs a converter before `hasRole` works. 401 and 403 happen before the controller, so their JSON is written in an `AuthenticationEntryPoint` and an `AccessDeniedHandler`.
:::

::::sheet
### The Spring Security filter chain for a REST API
Spring Security is a row of servlet filters that runs before `DispatcherServlet`. The API has its own **filter chain** for `/api/**`, which keeps no session and authenticates by bearer token.

```mermaid
flowchart TD
  R["Request"] --> B["BearerTokenAuthenticationFilter"]
  B --> E["ExceptionTranslationFilter"]
  E --> A["AuthorizationFilter"]
  A --> D["DispatcherServlet, controller"]
  B -.->|"bad token"| P1["401"]
  A -.->|"missing permission"| P3["403"]
```

### Configuring SecurityFilterChain with the resource server
Spring Security checks JWTs with `oauth2ResourceServer().jwt()`, so you don't write your own filter. The chain ends with `denyAll()`, so an endpoint without a rule returns 403.

```java
http.securityMatcher("/api/**")
  .csrf(c -> c.disable())   // token in a header
  .sessionManagement(s -> s
    .sessionCreationPolicy(STATELESS))
  .oauth2ResourceServer(rs -> rs.jwt(...))
  .authorizeHttpRequests(a -> a
    .anyRequest().denyAll());
```

### Creating a JWT with NimbusJwtEncoder at login
The controller hands the password to `AuthenticationManager`, which checks it through `DaoAuthenticationProvider`. If it is right, `NimbusJwtEncoder` signs an HS256 access token.

- `DelegatingPasswordEncoder` stores passwords as `{bcrypt}`
- A wrong email and a wrong password return the same error
- A JWT isn't encrypted, so keep sensitive data out
- For many services, SSO or MFA, use an IdP with RS256 and JWKS

### Configuring JwtDecoder and mapping roles to ROLE_
The `JwtDecoder` must **pin the algorithm**, check `iss` and use an HMAC key of at least 256 bits. By default only `scope` becomes an authority, so `hasRole` needs a `JwtAuthenticationConverter`.

| Claim in token | Authority |
| --- | --- |
| `scope: "read"` (default) | `SCOPE_read` |
| `roles: ["HR"]` + converter | `ROLE_HR` |

### Returning 401 and 403 as JSON, and configuring CORS
Authentication errors happen inside filters, so `@RestControllerAdvice` can't catch them. An SPA on another origin needs that exact origin in CORS and keeps the access token in JavaScript memory.

| Job | Configured in |
| --- | --- |
| Return 401 as JSON | `AuthenticationEntryPoint` |
| Return 403 as JSON | `AccessDeniedHandler` |
| Allow the refresh token cookie | `allowCredentials(true)` |

### Remember
- Disabling CSRF is safe only because the token travels in a header.
- A resource server checks tokens; an authorization server issues them.
- Don't put the whole permission list into the token.
- `AuthorizationFilter` replaced `FilterSecurityInterceptor`.
### Interview points
- Why can't `@RestControllerAdvice` catch an expired token? → It fails in a filter, before the controller.
- What must a `JwtDecoder` check? → The pinned algorithm, the signature, `iss` and expiry.
- When is signing HS256 yourself enough? → With a single API; many services need an IdP.
### Common mistakes
- Writing your own `JwtAuthenticationFilter` instead of using the resource server.
- Putting roles in the `scope` claim, which mixes an app's rights with user roles.
- Storing the access token in `localStorage`, where an XSS script can read it.
::::

You ask an AI to add JWT to the HR API. It gives you a class extending `OncePerRequestFilter` that takes the token out of the header, reads which algorithm the token claims to use, and verifies it with that algorithm. The test sends a valid token and passes. Later someone changes a token to `alg: none`, removes the signature, calls `GET /api/v1/users` and gets the full list of employees.

Spring Security already does this part. Below we rebuild an API that keeps no session, with code from a lab whose tests have been run (JDK 21, Spring Boot 4.0.3). If you are still deciding between sessions and JWT, read [the authentication post](https://steelreed.com/en/posts/xac-thuc-session-cookie-va-jwt/) first.

## A request passes the Spring Security filter chain first

```mermaid
flowchart LR
  R["Request + Bearer"] --> B["BearerTokenAuthenticationFilter"]
  B --> E["ExceptionTranslationFilter<br/>401 / 403"]
  E --> A["AuthorizationFilter"]
  A --> D["Controller"]
```

Spring Security is a row of filters in front of `DispatcherServlet`. `BearerTokenAuthenticationFilter` takes the token from the header and asks the `JwtDecoder` to check it. If the token is fine, `AuthorizationFilter` looks up what this path requires. The filter in the middle turns "not logged in" into a 401 and "not allowed" into a 403. An invalid request is sent back at this step, and the controller code doesn't run.

The whole row is configured in one bean:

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

Reading from the bottom, `denyAll()` deserves the most attention. When someone adds an endpoint next month and forgets its rule, they get a 403 the first time they try it, instead of leaving an endpoint anyone can call without the team noticing. `csrf.disable()` is only right while the token travels in a header. The day you move the access token into a cookie, turn it back on.

## Pinning HS256 in NimbusJwtDecoder

An incoming token was handed to you by an outsider, and that includes the `alg` line in its header. So the server has to choose the algorithm in advance, `NimbusJwtDecoder.withSecretKey(key).macAlgorithm(MacAlgorithm.HS256).build()`, and the `alg: none` token from the beginning is rejected. Add a validator for `iss`. When several APIs accept tokens from the same issuer, check `aud` as well.

The key has to be at least 256 bits and come from an environment variable. Anyone holding one token can guess at the key on their own machine as often as they like, and the server doesn't know. A short key like `123456` is guessed very quickly.

## Creating a JWT with NimbusJwtEncoder at login

The login endpoint hands the email and password to the `AuthenticationManager` and doesn't compare anything itself. If they are right, it signs a 15-minute access token with `NimbusJwtEncoder`. A wrong email and a wrong password get the same message, so outsiders can't find out which emails have an account.

The token only needs `sub`, `roles` and its expiry. A JWT is signed but not encrypted, and anyone holding it can read it.

Since Spring Security 7, after a password login, the list of authorities also contains `FACTOR_PASSWORD`, which is used for multi-factor authentication. If you put all of `getAuthorities()` into the `roles` claim, the token carries that too, so keep only the ones that start with `ROLE_`.

HS256 uses one key for both signing and checking. For one API and your own frontend that is simple and enough. When a second service needs to check tokens, giving it the key also gives it the power to issue them. At that point I would move login to a separate place such as Keycloak, sign with RS256, and let the services fetch only the public key.

## Configuring CORS and storing the access token in an SPA

If the SPA is on another origin, the browser first sends an `OPTIONS` request to ask for permission. That request carries no token, so the chain needs `.cors(...)` to answer it before the permission check. List the exact origin of your frontend. Don't use `*`, because cookies can't be sent along with it.

The frontend keeps the access token in a JavaScript variable and, after a page reload, gets a new one with [a refresh token in an `HttpOnly` cookie](https://steelreed.com/en/posts/refresh-token-xoay-vong-va-phan-quyen-spring/). `localStorage` is more convenient, but if the page has an XSS bug, the attacker's script can read the token.

On the first run many people meet two problems: the role is in the token and they still get a 403, and the 401 doesn't come back in the JSON they wrote. The two exercises below deal with them.

## Exercises

### Exercise 1: The token has role HR but hasRole returns 403

The token has `"roles": ["HR"]`, the endpoint says `hasRole("HR")`, and still every request gets a 403. The AI suggests changing the claim to `"scope": "HR"` and using `hasAuthority("SCOPE_HR")`. What is your fix?

::::deep[Solution to Exercise 1]
By default the resource server only reads the `scope` or `scp` claim and puts `SCOPE_` in front. The `roles` claim is ignored, so the user has no authorities at all.

The AI's suggestion works but mixes two ideas. A scope is the part of a user's rights that they hand to an application; a role is what the user may do. When you later move to a real identity provider, `SCOPE_HR` will sit among real scopes and nobody will remember why.

Fix it with a `JwtGrantedAuthoritiesConverter` using `setAuthoritiesClaimName("roles")` and `setAuthorityPrefix("ROLE_")`, attached to the chain through a `JwtAuthenticationConverter`. In the code above, that is `rolesConverter()`.
::::

### Exercise 2: The 401 doesn't return a JSON ProblemDetail

The team writes a `@RestControllerAdvice` that catches `AuthenticationException` and returns a ProblemDetail. Calling the API without a token still returns the default body. Why, and where do you fix it?

::::deep[Solution to Exercise 2]
The error happens in a filter, before `DispatcherServlet`, so controller advice never sees it.

Write an `AuthenticationEntryPoint` that returns 401 with a `WWW-Authenticate: Bearer` header, and an `AccessDeniedHandler` that returns 403, both as `application/problem+json`. Attach them in two places: in `oauth2ResourceServer(...)` for bad tokens and in `exceptionHandling(...)` for requests with no token. Forget one of them and half of the errors keep the old body.

Don't put the detailed reason, such as expired or bad signature, in the body. The server log is the place for it.
::::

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
