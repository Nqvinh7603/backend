---
title: "How do you implement JWT authentication and authorization in Spring Security end to end?"
level: mid
access: pro
order: 420
subtopic: spring-security-oauth
tags: [spring-security, jwt, authentication, authorization]
posts: [spring-security-rest-jwt-resource-server, refresh-token-xoay-vong-va-phan-quyen-spring]
related: [jwt-structure-resource-server, resource-server-jwt-validation-checklist, spring-security-filter-chain-jwt-filter, refresh-token-rotation-reuse-detection]
quiz:
  question: "You build JWT login in Spring Boot: `/auth/login` issues tokens with `JwtEncoder`. How should the other APIs accept and verify tokens?"
  options:
    - "Write your own `OncePerRequestFilter` to parse and verify the JWT"
    - "Verify the token in each controller with `JwtDecoder`"
    - "Read claims from the payload without verifying, since you issued it"
    - "Use `oauth2ResourceServer().jwt()` to verify the signature and `exp`"
  answer: 3
  why: "The built-in resource server verifies the signature and `exp` and maps claims to authorities, with fewer places to get wrong than a custom filter or per-controller code. Without verification anyone can edit the payload."
---

## Short answer

Split it into two halves and **use what's built in**: **issue tokens** at `/auth/login` (`AuthenticationManager` checks the password, **`JwtEncoder`** signs a short token), **accept tokens** with **`oauth2ResourceServer().jwt()`**. Authorize with `authorizeHttpRequests` for URLs and **`@PreAuthorize`** for methods.

```mermaid
sequenceDiagram
  participant C as Client
  participant L as /auth/login
  participant R as Resource server
  C->>L: user, password
  L->>L: AuthenticationManager, JwtEncoder
  L-->>C: access_token 900s
  C->>R: GET /orders, Bearer token
  R->>R: JwtDecoder, authorities, @PreAuthorize
```

**3 points to say:**

1. Issue: **`AuthenticationManager` + `JwtEncoder`**, access tokens of **5–15 minutes**; don't hand-write a JWT filter.
2. Accept: **`oauth2ResourceServer().jwt()`** verifies the signature and `exp`; a converter maps the `roles` claim to **`ROLE_`** authorities.
3. URL rules for coarse access, **`@PreAuthorize`** for data-based access; with many services or SSO/MFA, replace the issuing half with an **IdP**.

## 1. The overall flow?

```text
POST /auth/login {user, pass} → AuthenticationManager → JwtEncoder → {access_token, 900s}
GET /orders  Authorization: Bearer <token>
   → BearerTokenAuthenticationFilter → JwtDecoder (signature, exp) → authorities → @PreAuthorize
```

## 2. Issuing the token at the login endpoint?

```java
@PostMapping("/auth/login")
TokenResponse login(@RequestBody LoginRequest req) {
    Authentication auth = authManager.authenticate(
        UsernamePasswordAuthenticationToken.unauthenticated(req.username(), req.password()));
    Instant now = Instant.now();
    var claims = JwtClaimsSet.builder()
        .issuer("https://api.shop.vn").subject(auth.getName()).audience(List.of("shop-api"))
        .issuedAt(now).expiresAt(now.plus(Duration.ofMinutes(15)))
        .claim("roles", auth.getAuthorities().stream().map(GrantedAuthority::getAuthority)
                            .filter(a -> a.startsWith("ROLE_")).map(a -> a.substring(5)).toList())
        .build();
    var header = JwsHeader.with(MacAlgorithm.HS256).build();
    return new TokenResponse(encoder.encode(JwtEncoderParameters.from(header, claims)).getTokenValue(), 900);
}   // wrong password: BadCredentialsException → 401
```

Keep only `ROLE_*` because since Spring Security 7, `getAuthorities()` also contains authentication-factor authorities such as `FACTOR_PASSWORD`.

## 3. Accepting the token and authorizing?

```java
@Bean
SecurityFilterChain api(HttpSecurity http) throws Exception {
    var roles = new JwtGrantedAuthoritiesConverter();
    roles.setAuthoritiesClaimName("roles");
    roles.setAuthorityPrefix("ROLE_");
    var converter = new JwtAuthenticationConverter();
    converter.setJwtGrantedAuthoritiesConverter(roles);

    return http.csrf(c -> c.disable())                    // only because the token travels in a header, not a cookie
        .sessionManagement(s -> s.sessionCreationPolicy(SessionCreationPolicy.STATELESS))
        .authorizeHttpRequests(a -> a.requestMatchers("/auth/login").permitAll()
                                     .requestMatchers("/admin/**").hasRole("ADMIN")
                                     .anyRequest().authenticated())
        .oauth2ResourceServer(o -> o.jwt(j -> j.jwtAuthenticationConverter(converter)))
        .build();
}

@PreAuthorize("hasRole('ADMIN') or #customerId == authentication.name")   // needs @EnableMethodSecurity
public List<OrderDto> ordersOf(String customerId) { ... }
```

## 4. Common mistakes when rolling it yourself?

- **Tokens living too long** (several days) without a refresh token: one leak and you lose control for a week.
- **A weak secret, or one in Git**: HS256 needs a random key of ≥ 256 bits, read from a secret manager.
- **Sensitive data in the payload**: the payload is only base64, anyone holding the token can read it.
- **No `aud`/`iss` check**: tokens issued for another system sharing the key get through.
- **Returning 500 instead of 401/403**: an `@ExceptionHandler(Exception.class)` swallows `AccessDeniedException`.
- **Forgetting data-level permissions**: having the USER role lets anyone view everyone's orders (IDOR).

## Follow-up questions

- **What happens when the token expires?** A refresh token in an `HttpOnly` cookie, rotated on every use; see the separate question.
- **Why not write your own `JwtAuthenticationFilter`?** It is easy to forget checking `alg` and `exp`, to handle errors non-standardly, and to register the filter twice.
- **Trap:** "Disabling CSRF is standard for every JWT API." Only when the token is not in a cookie; put the token in a cookie and CSRF protection must come back.

::::deep[The key, encoder, decoder and AuthenticationManager beans (Spring Security 7)]
```java
@Bean SecretKey jwtKey(@Value("${app.jwt.secret}") String base64) {          // ≥ 256 bits, from a secret manager
    return new SecretKeySpec(Base64.getDecoder().decode(base64), "HmacSHA256");
}
@Bean JwtEncoder jwtEncoder(SecretKey key) { return NimbusJwtEncoder.withSecretKey(key).build(); }  // 7.0+

@Bean JwtDecoder jwtDecoder(SecretKey key) {
    var d = NimbusJwtDecoder.withSecretKey(key).macAlgorithm(MacAlgorithm.HS256).build();
    d.setJwtValidator(new DelegatingOAuth2TokenValidator<>(
        JwtValidators.createDefaultWithIssuer("https://api.shop.vn"),
        new JwtClaimValidator<List<String>>("aud", a -> a != null && a.contains("shop-api"))));
    return d;
}

@Bean AuthenticationManager authManager(UserDetailsService users, PasswordEncoder encoder) {
    var provider = new DaoAuthenticationProvider(users);
    provider.setPasswordEncoder(encoder);
    return new ProviderManager(provider);
}
```

When you move to an IdP: delete the login endpoint, the `JwtEncoder`, the `JwtDecoder` and the key bean; replace them with `spring.security.oauth2.resourceserver.jwt.issuer-uri`. The authorization part stays the same, which is the benefit of using the resource server from day one.
::::
