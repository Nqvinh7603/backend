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

You ask an AI to add JWT to the HR API. It gives you a hand-written filter that verifies each token with whatever algorithm the token claims. Later someone changes a token to `alg: none`, removes the signature, calls `GET /api/v1/users` and gets the full list of employees.

Spring Security already does this part. The code below comes from a lab whose tests have been run (JDK 21, Spring Boot 4.0.3). If you are still deciding between sessions and JWT, read [the authentication post](https://steelreed.com/en/posts/xac-thuc-session-cookie-va-jwt/) first.

## A request passes the Spring Security filter chain first

**Spring Security is a row of filters in front of `DispatcherServlet`. An invalid request is sent back there, and the controller code doesn't run.**

```mermaid
flowchart LR
  R["Request + Bearer"] --> B["BearerTokenAuthenticationFilter"]
  B --> E["ExceptionTranslationFilter<br/>401 / 403"]
  E --> A["AuthorizationFilter"]
  A --> D["Controller"]
```

1. `BearerTokenAuthenticationFilter` takes the token from the header and asks the `JwtDecoder` to check it.
2. `ExceptionTranslationFilter` turns "not logged in" into a 401 and "not allowed" into a 403.
3. `AuthorizationFilter` looks up what this path requires.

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

- `denyAll()`: whoever adds an endpoint and forgets its rule gets a 403 on the first try, instead of leaving it open without the team noticing.
- `csrf.disable()` is only right while the token travels in a header. If you move the access token into a cookie, turn CSRF protection back on.

## Pinning HS256 in NimbusJwtDecoder

**The `alg` line in a token comes from an outsider, so the server has to choose the algorithm in advance. The `alg: none` token from the beginning is then rejected.**

- Build the decoder with `NimbusJwtDecoder.withSecretKey(key).macAlgorithm(MacAlgorithm.HS256).build()`.
- Add a validator for `iss` (the issuer). When several APIs accept tokens from the same issuer, check `aud` (the intended receiver) as well.
- Use a key of at least 256 bits from an environment variable. Anyone holding one token can guess at the key on their own machine without the server knowing, and `123456` falls very quickly.

## Creating a JWT with NimbusJwtEncoder at login

**The token should only hold `sub`, `roles` and its expiry, because a JWT is signed but not encrypted, and anyone holding it can read it.**

1. Hand the email and password to the `AuthenticationManager`; don't compare them yourself.
2. If they are right, sign a 15-minute access token with `NimbusJwtEncoder`.
3. Give a wrong email and a wrong password the same message, so outsiders can't find out which emails have an account.

Since Spring Security 7, after a password login `getAuthorities()` also contains `FACTOR_PASSWORD`, used for multi-factor authentication. Put only the authorities that start with `ROLE_` into the `roles` claim.

HS256 uses one key for both signing and checking, which is enough for one API. Giving a second service the key also lets it issue tokens. At that point move login to Keycloak, sign with RS256, and let services fetch only the public key.

## Configuring CORS and storing the access token in an SPA

**Configure `.cors(...)` with the exact origin of your frontend, and keep the access token in a JavaScript variable instead of `localStorage`.**

- If the SPA is on another origin, the browser first sends an `OPTIONS` request without a token. `.cors(...)` answers it before the permission check.
- Don't use `*` as the origin, because cookies can't be sent along with it.
- After a page reload, get a new token with [a refresh token in an `HttpOnly` cookie](https://steelreed.com/en/posts/refresh-token-xoay-vong-va-phan-quyen-spring/). `localStorage` is more convenient, but if the page has an XSS bug, the attacker's script can read the token.

The two exercises below deal with two common first-run problems: a 403 although the role is in the token, and a 401 that doesn't come back in the JSON you wrote.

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
