---
title: "Spring Security for REST APIs: a stateless filter chain, login and JWT with the resource server"
description: "Hands-on Spring Boot 4 / Spring Security 7: a filter chain for a stateless API, password storage with DelegatingPasswordEncoder, a login endpoint with AuthenticationManager, issuing JWTs with NimbusJwtEncoder, validating them with the resource server, mapping a roles claim to ROLE_, JSON 401/403 and CORS for an SPA."
date: 2026-11-18
area: security
level: senior
kind: practice
series: backend-fundamentals
tags: [spring-security, jwt, oauth2-resource-server, filter-chain, bcrypt, cors]
---

> **Spring Security for REST APIs** series: **1. JWT with the resource server** · [2. Refresh tokens and authorization](/en/posts/refresh-token-xoay-vong-va-phan-quyen-spring)

JWT, sessions and token pitfalls are covered in [authentication: session cookies and JWT](/en/posts/xac-thuc-session-cookie-va-jwt); this post is the hands-on part on Spring Boot 4 and Spring Security 7. By the end you can configure a stateless API yourself: login returns an access token, every later request carries `Authorization: Bearer`, and 401/403 come back as proper JSON. All code comes from a lab whose tests were run (JDK 21, Boot 4.0.3).

:::summary
- A stateless API = one `SecurityFilterChain` with `securityMatcher("/api/**")`, `STATELESS`, CSRF off (safe only because the token travels in a header, not a cookie).
- Don't write your own JWT filter: use `oauth2ResourceServer().jwt()`, Spring already ships `BearerTokenAuthenticationFilter`.
- Login: `AuthenticationManager` + `DaoAuthenticationProvider` check the password, then `NimbusJwtEncoder` signs an HS256 token.
- The `JwtDecoder` must **pin the algorithm**, check `iss`, and use an HMAC key of at least 256 bits.
- By default the `scope` claim becomes `SCOPE_xxx`; for `hasRole`, use a `JwtAuthenticationConverter` (`roles` claim → `ROLE_xxx`).
- #1 trap: authentication errors happen in filters, **before** `@RestControllerAdvice`, so JSON 401/403 must come from an `AuthenticationEntryPoint` and an `AccessDeniedHandler`.

**Picture it:** the filter chain is the security line at the building entrance; controllers are the offices inside. Someone stopped at the door never meets the receptionist inside (the controller advice).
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

## 1. The filter chain for a stateless API

**Key idea:** an API gets its own chain for `/api/**`: no session, no CSRF, bearer-token authentication.

```mermaid
flowchart LR
  R[Request] --> C[CorsFilter]
  C --> B[BearerTokenAuthenticationFilter]
  B --> E[ExceptionTranslationFilter]
  E --> A[AuthorizationFilter]
  A --> D[DispatcherServlet and controller]
  B -.bad token.-> P401[401 via AuthenticationEntryPoint]
  A -.missing permission.-> P403[403 via AccessDeniedHandler]
```

| Filter | Job |
| --- | --- |
| **`BearerTokenAuthenticationFilter`** | Takes the token from the header, calls the `JwtDecoder`, puts an `Authentication` into the `SecurityContext` |
| **`ExceptionTranslationFilter`** | Catches exceptions from later filters: not authenticated → 401, not allowed → 403 |
| **`AuthorizationFilter`** | Checks the `authorizeHttpRequests` rules through an `AuthorizationManager` |

:::pitfall[FilterSecurityInterceptor is a thing of the past]{level=mid}
Since Spring Security 6 the authorization step is **`AuthorizationFilter`**; look for the new name in debug logs.
:::

The lab's real configuration (CORS and beans further down):

```java
@Bean
SecurityFilterChain api(HttpSecurity http, PermissionAuthorizationManager permissionCheck,
                        ProblemJsonSecurityHandlers problems) throws Exception {
    http.securityMatcher("/api/**")
        .csrf(csrf -> csrf.disable())                 // access token travels in a header, not a cookie
        .cors(Customizer.withDefaults())
        .sessionManagement(s -> s.sessionCreationPolicy(SessionCreationPolicy.STATELESS))
        .authorizeHttpRequests(auth -> auth
            .requestMatchers(HttpMethod.POST, "/api/v1/auth/login", "/api/v1/auth/refresh").permitAll()
            .requestMatchers(HttpMethod.POST, "/api/v1/auth/logout").authenticated()
            .requestMatchers("/api/v1/**").access(permissionCheck)   // part 2
            .anyRequest().denyAll())                                  // deny by default
        .oauth2ResourceServer(rs -> rs
            .jwt(jwt -> jwt.jwtAuthenticationConverter(jwtAuthenticationConverter()))
            .authenticationEntryPoint(problems)
            .accessDeniedHandler(problems))
        .exceptionHandling(e -> e.authenticationEntryPoint(problems).accessDeniedHandler(problems));
    return http.build();
}
```

:::tradeoff[Disabling CSRF: when it is safe]{level=senior}
Safe because the browser never sends the `Authorization` header automatically. Move the access token into a cookie and you must turn CSRF back on or check `Origin`.
:::

::::deep[FilterSecurityInterceptor, CSRF and deny-by-default]
- Many older guides describe the authorization step as `FilterSecurityInterceptor`; it only remains for the old (deprecated) `authorizeRequests`. Use the new names when writing custom rules too.
- CSRF abuses the browser **sending cookies automatically**. The `/auth/refresh` endpoint takes the refresh token from a cookie; there the defences are `SameSite=Strict`, a narrow `Path` and CORS limited to the SPA's origin (part 2).
- The final `anyRequest().denyAll()` is deny-by-default: a new endpoint whose rule you forgot returns 403 instead of being wide open.
::::

## 2. Resource server, authorization server or an external IdP

**Key idea:** a resource server only **validates** tokens, an authorization server **issues** them; a single API can issue its own HS256 JWTs, many services should use an IdP with RS256 + JWKS.

| Option | Fits when | Cost |
| --- | --- | --- |
| Self-issued HS256 JWT + resource server | One API, your own frontend | You own login, refresh, keys; every verifying service holds the **same** secret |
| Spring Authorization Server | You must be an OAuth2 provider for third parties | Lots of code and flows, hard to operate |
| External IdP (Keycloak...) | Many services, SSO, MFA, social login | One more system; the API only needs `issuer-uri` |

:::pitfall[A JWT is signed, not encrypted]{level=junior}
Header and payload are just Base64url anyone can read; the signature prevents **tampering**, not **reading**. Never put passwords, card numbers or personal data into claims.
:::

::::deep[HS256 or asymmetric keys, and why not to write your own filter]
- Example IdPs: Keycloak, Auth0, Cognito. With HS256, whoever holds the secret can **sign** tokens. From two services on: RS256/ES256, the IdP keeps the private key, services fetch public keys from the JWKS. JWKS setup and the `aud` check are in [section 7 of the authentication post](/en/posts/xac-thuc-session-cookie-va-jwt).
- You often read that JWTs are "encrypted with HS256/RS256", with decoding called "decryption". Wrong: a JWS is **signed**.
- Don't hand-write a `OncePerRequestFilter` that parses JWTs: the `spring-boot-starter-security-oauth2-resource-server` starter already extracts the header, verifies the signature and `exp`/`nbf`, and answers 401 with an RFC 6750 `WWW-Authenticate` header.
::::

## 3. Storing passwords and loading users

**Key idea:** `DelegatingPasswordEncoder` (`{bcrypt}` prefix) lets you switch algorithms later without breaking old hashes; a wrong email fails exactly like a wrong password.

```java
@Bean
PasswordEncoder passwordEncoder() {
    // {bcrypt}$2a$10$... : the prefix lets you migrate to argon2 later
    return PasswordEncoderFactories.createDelegatingPasswordEncoder();
}
```

```java
@Override
@Transactional(readOnly = true)
public UserDetails loadUserByUsername(String email) {
    var u = users.findByEmailIgnoreCase(email)            // @EntityGraph loads roles too
            .orElseThrow(() -> new UsernameNotFoundException("Bad credentials"));
    return User.withUsername(u.getEmail())
            .password(u.getPassword())
            .roles(u.getRoles().stream().map(r -> r.getName()).toArray(String[]::new)) // -> ROLE_xxx
            .build();
}
```

BCrypt only reads the first **72 bytes**, so the DTO caps it with `@Size(max = 72)`.

::::deep[BCrypt and hiding which emails exist]
- The cap stops users thinking the rest matters. Why BCrypt/Argon2 and which cost: [storing passwords and encrypting personal data](/en/posts/luu-mat-khau-va-ma-hoa-du-lieu-ca-nhan).
- The `UserDetailsService` loads a user by email. `DaoAuthenticationProvider` hides `UsernameNotFoundException` behind `BadCredentialsException` by default, so attackers can't probe which emails exist. Keep the exception message neutral anyway, in case someone logs it.
::::

## 4. The login endpoint: AuthenticationManager, then sign a JWT

**Key idea:** the controller never compares passwords: it hands them to the `AuthenticationManager`, gets an authenticated `Authentication`, then the `JwtService` signs an access token.

```mermaid
sequenceDiagram
  participant SPA
  participant API as AuthController
  participant AM as AuthenticationManager
  participant DB
  SPA->>API: POST /api/v1/auth/login {email, password}
  API->>AM: authenticate(unauthenticated token)
  AM->>DB: loadUserByUsername(email)
  AM-->>API: Authentication (ROLE_ADMIN, FACTOR_PASSWORD)
  API-->>SPA: 200 {accessToken} + Set-Cookie refresh_token
```

```java
@PostMapping("/login")
public ResponseEntity<ApiResponse<TokenResponse>> login(@Valid @RequestBody LoginRequest req) {
    Authentication auth = authManager.authenticate(
            UsernamePasswordAuthenticationToken.unauthenticated(req.email(), req.password()));
    var user = users.findByEmailIgnoreCase(auth.getName()).orElseThrow();
    // Spring Security 7 also adds FACTOR_PASSWORD; keep only ROLE_ authorities in the token.
    var roles = auth.getAuthorities().stream().map(a -> a.getAuthority())
            .filter(a -> a.startsWith("ROLE_")).map(a -> a.substring(5)).toList();
    return withTokens(jwtService.issueAccessToken(user.getEmail(), roles), refreshTokens.issue(user));
}
```

Boot doesn't expose an `AuthenticationManager` for controllers, so declare it explicitly:

```java
@Bean
AuthenticationManager authenticationManager(UserDetailsService uds, PasswordEncoder encoder) {
    DaoAuthenticationProvider provider = new DaoAuthenticationProvider(uds);
    provider.setPasswordEncoder(encoder);
    return new ProviderManager(provider);
}
```

:::til[Spring Security 7 adds FACTOR_* authorities]{level=senior}
Password login gets `FACTOR_PASSWORD`, a bearer token gets `FACTOR_BEARER`. Dump `getAuthorities()` into the `roles` claim and the token carries `FACTOR_PASSWORD`; keep only `ROLE_`.
:::

:::pitfall[authentication.getEmail() does not exist]{level=junior}
The identity is **`getName()`** (here, the email). A prompt telling the AI to use `authentication.getEmail()` yields code that won't compile.
:::

::::deep[Login errors, FACTOR_* and getEmail]
- A wrong password throws `BadCredentialsException`; an `@ExceptionHandler` in the controller turns it into a 401 ProblemDetail "Invalid email or password". It works because the error happens **inside** the controller, not in a filter.
- Since Security 7 (Boot 4), each way of authenticating adds a "factor" authority, the building block for MFA: a rule can require two factors. A token carrying `FACTOR_PASSWORD` throws off every permission based on that list.
- `getName()` is the email because `UserDetails` uses email as username. Worse than a compile error: the AI "fixes" it by casting the principal arbitrarily.
::::

## 5. Signing and verifying tokens

**Key idea:** encoder and decoder share one `SecretKey` of at least 256 bits from an environment variable; the decoder pins HS256, checks `iss`, and never trusts the header's `alg`.

```java
public String issueAccessToken(String email, Collection<String> roles) {
    Instant now = Instant.now();
    JwtClaimsSet claims = JwtClaimsSet.builder()
            .issuer(props.issuer()).subject(email)
            .issuedAt(now).expiresAt(now.plus(props.accessTtl()))   // 15 minutes
            .claim("roles", List.copyOf(roles))                      // no password, no PII
            .build();
    JwsHeader header = JwsHeader.with(MacAlgorithm.HS256).build();
    return encoder.encode(JwtEncoderParameters.from(header, claims)).getTokenValue();
}
```

::::deep[SecretKey, JwtEncoder, JwtDecoder beans and configuration]
```java
@Bean
SecretKey jwtKey(JwtProperties props) {
    byte[] bytes = Base64.getDecoder().decode(props.secret());
    if (bytes.length < 32) throw new IllegalStateException("HS256 key must be at least 256 bits");
    return new SecretKeySpec(bytes, "HmacSHA256");
}

@Bean
JwtEncoder jwtEncoder(SecretKey jwtKey) {
    return new NimbusJwtEncoder(new ImmutableSecret<>(jwtKey));
}

@Bean
JwtDecoder jwtDecoder(SecretKey jwtKey, JwtProperties props) {
    NimbusJwtDecoder decoder = NimbusJwtDecoder.withSecretKey(jwtKey)
            .macAlgorithm(MacAlgorithm.HS256)          // pin the algorithm
            .build();
    decoder.setJwtValidator(JwtValidators.createDefaultWithIssuer(props.issuer())); // exp, nbf, iss
    return decoder;
}
```

```properties
# Dev only; shared environments read it from an env var / secret manager
app.jwt.secret=${JWT_SECRET:ZGV2LW9ubHktc2VjcmV0LWRldi1vbmx5LXNlY3JldC0zMmJ5dGVzISE=}
app.jwt.issuer=https://hr.example.dev
app.jwt.access-ttl=15m
app.jwt.refresh-ttl=7d
```

`JwtProperties` is a `record` with `@ConfigurationProperties(prefix = "app.jwt")`, `Duration` for TTLs, and it throws at startup if the secret is missing: an app that refuses to start beats one running with an empty secret.
::::

| The decoder must | Blocks |
| --- | --- |
| **Pin the algorithm** | Algorithm swapping (RS256 → HS256 with the public key as secret, or `alg: none`) |
| **Check `iss`** (and `aud` once several APIs exist) | Tokens from another system |
| **Use a long enough key** (HMAC-SHA256 ≥ 256 bits) | A secret like "123456" brute-forced offline from one token |

The lab checks this with a test: a token with its last two characters changed → 401.

## 6. From a `roles` claim to `ROLE_xxx`

**Key idea:** by default the `scope`/`scp` claim becomes `SCOPE_xxx`; tokens carrying `roles` need a `JwtAuthenticationConverter` for `hasRole` to work.

```java
static JwtAuthenticationConverter jwtAuthenticationConverter() {
    JwtGrantedAuthoritiesConverter roles = new JwtGrantedAuthoritiesConverter();
    roles.setAuthoritiesClaimName("roles");   // claim "roles": ["HR"]
    roles.setAuthorityPrefix("ROLE_");        // -> ROLE_HR
    JwtAuthenticationConverter converter = new JwtAuthenticationConverter();
    converter.setJwtGrantedAuthoritiesConverter(roles);
    return converter;
}
```

:::pitfall[Stuffing roles into the scope claim]{level=mid}
A **scope** is what a user delegates to a client; a **role** is what the user may do. Use a dedicated `roles` claim from day one.
:::

::::deep[Scopes vs roles, permissions stay out of the token]
- Many examples use `"scope": "ADMIN USER"` to ride on the default configuration: it works but mixes concepts (scope: this app may read your calendar). With a real IdP tokens carry both, and `SCOPE_ADMIN` gets confused with real scopes.
- Don't put the full permission list into the token: it bloats, and a permission change waits for the token to expire. The lab keeps only coarse roles; permissions are looked up on the server ([part 2](/en/posts/refresh-token-xoay-vong-va-phan-quyen-spring)).
::::

## 7. 401 and 403 as JSON

**Key idea:** URL-level errors are raised in filters, before the `DispatcherServlet`, so `@RestControllerAdvice` never sees them; an `AuthenticationEntryPoint` (401) and an `AccessDeniedHandler` (403) return ProblemDetail.

```java
@Override
public void commence(HttpServletRequest req, HttpServletResponse res, AuthenticationException ex) throws IOException {
    res.setHeader("WWW-Authenticate", "Bearer");
    write(res, 401, "Unauthorized", "Missing, invalid or expired access token");
}

@Override
public void handle(HttpServletRequest req, HttpServletResponse res, AccessDeniedException ex) throws IOException {
    write(res, 403, "Forbidden", "You do not have permission for " + req.getMethod() + " " + req.getRequestURI());
}
```

Register the handler on **both** `oauth2ResourceServer(...)` (bad tokens) and `exceptionHandling(...)` (no token).

::::deep[401 test and body contents]
- The lab's test: no token → 401, `WWW-Authenticate: Bearer`, content type `application/problem+json`. Shared error format and ProblemDetail: [error handling in Spring Boot](/en/posts/xu-ly-loi-spring-boot).
- Don't put the reason (expired, bad signature) into the 401 body: server logs are enough, the client only needs to know whether to refresh or log in again.
::::

## 8. CORS for an SPA and where the access token lives

**Key idea:** CORS for the exact origin, the `Authorization` header allowed and `allowCredentials(true)` (to send the refresh cookie); the access token lives in JS **memory**.

```java
CorsConfiguration cfg = new CorsConfiguration();
cfg.setAllowedOrigins(origins);                 // exact origins, never "*" with credentials
cfg.setAllowedMethods(List.of("GET", "POST", "PUT", "PATCH", "DELETE"));
cfg.setAllowedHeaders(List.of("Authorization", "Content-Type"));
cfg.setAllowCredentials(true);
cfg.setMaxAge(3600L);
```

`.cors(Customizer.withDefaults())` in the chain lets the `OPTIONS` preflight through **before** a token is demanded.

:::pitfall[Keeping the access token in localStorage]{level=mid}
A single XSS bug lets a script read `localStorage` and ship the token away. Keep a 15-minute access token in a JS variable, the refresh token in an `HttpOnly` cookie.
:::

::::deep[Preflight and where tokens live]
- Without `.cors(...)` the browser reports a CORS error while Postman still works (explained in [web and HTTP](/en/posts/web-va-rest-api)).
- Many login-flow diagrams end with "client saves the token to localStorage", often right after advising against it.
- The token is lost on reload, so call `/refresh`; JS can't read the `HttpOnly` cookie. XSS can still call the API as the user while the page is open, but can't carry the token elsewhere.
::::

## 9. The lab: what was run

**Key idea:** the HR API lab (Spring Boot 4.0.3, JDK 21, H2) runs `mvn test`: 29 tests, 28 pass, 1 skipped (Testcontainers PostgreSQL; no running Docker engine on this machine).

| Check | Result |
| --- | --- |
| `POST /api/v1/auth/login` (`dev` profile) | 200 with `Set-Cookie: refresh_token=...; Path=/api/v1/auth; HttpOnly; Secure; SameSite=Strict` |
| `GET /api/v1/users/1` without a token | 401, `WWW-Authenticate: Bearer` |
| Integration tests (`@SpringBootTest` + MockMvc) | Wrong password, tampered token → 401; token from login can call the API |

::::deep[What a senior would change in this lab]
- **Many services**: move to RS256/ES256 with JWKS and rotate keys by `kid`; HS256 forces every service to hold a key that can sign tokens.
- **Check `aud`**: add a `JwtClaimValidator` for the audience when more than one API shares an issuer.
- **Rate-limit** the login endpoint (per IP and per email) and lock out temporarily after repeated failures; BCrypt is slow on purpose, which also makes it a DoS target.
- **Audit-log** successful and failed logins, never the password or token.
- **Don't issue tokens yourself** if the organisation already has an IdP: the API only needs `spring.security.oauth2.resourceserver.jwt.issuer-uri`.
- **Test security with tests**: `alg: none`, expired token (inject a `Clock`), foreign issuer should all have automated tests.
::::

## Remember

- [ ] Draw the filter order from request to controller and point at where 401 and 403 come from.
- [ ] Disabling CSRF is safe only while the token travels in a header.
- [ ] A `JwtDecoder` checks three things: pinned algorithm, `iss`, a long enough key.
- [ ] HS256 is a poor fit for many services: use an IdP with RS256 + JWKS.
- [ ] A `JwtAuthenticationConverter` makes `hasRole` work with a `roles` claim.
- [ ] `@RestControllerAdvice` can't catch filter-level 401/403.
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
