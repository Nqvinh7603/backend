---
title: "How do you implement JWT authentication and authorization in Spring Security end to end?"
level: mid
access: pro
order: 420
subtopic: spring-security-oauth
tier: extended
tags: [spring-security, jwt, authentication, authorization]
posts: [spring-security-rest-jwt-resource-server, refresh-token-xoay-vong-va-phan-quyen-spring]
related: [jwt-structure-resource-server, resource-server-jwt-validation-checklist, spring-security-filter-chain-jwt-filter, refresh-token-rotation-reuse-detection]
quiz:
  question: "You build JWT login in Spring Boot: `/auth/login` issues tokens with `JwtEncoder`. How should the other APIs accept and verify tokens?"
  options:
    - "Write your own `OncePerRequestFilter` to parse and verify the JWT"
    - "Verify the token in each controller with `JwtDecoder`"
    - "Read claims from the payload without verifying, since you issued it"
    - "Use `oauth2ResourceServer(o -> o.jwt(...))` to verify the signature and `exp`"
  answer: 3
  why: "The built-in resource server verifies the signature and `exp` and maps claims to authorities, with fewer places to get wrong than a custom filter or per-controller code. Without verification anyone can edit the payload."
  wrong:
    - "It works, but you must handle the signature, `exp`, the 401 and claim mapping yourself. One missed step is a hole."
    - "Forget one controller and that endpoint is wide open, and URL rules or `@PreAuthorize` have no user to check."
    - "The payload is plain Base64URL, so a client can edit `sub` or the role. Only the signature check proves you issued the token."
---

## Short answer

Split it in two and **use what's built in**: **issue tokens** at `/auth/login` with **`JwtEncoder`**, **accept tokens** with **`oauth2ResourceServer(o -> o.jwt(...))`**. Authorize with URL rules and **`@PreAuthorize`**.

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

1. Access tokens live 5–15 minutes.
2. Don't hand-write a JWT filter.
3. Many services or SSO: use an IdP.

## 1. Issuing tokens at the login endpoint?

Like a badge desk: check your ID (password), then print a badge with an expiry, stamped with the company seal.

```java
Authentication auth = authManager.authenticate(new UsernamePasswordAuthenticationToken(user, pass));
JwtClaimsSet claims = JwtClaimsSet.builder().subject(auth.getName())
    .expiresAt(Instant.now().plus(15, MINUTES)).claim("roles", roles(auth)).build();
return jwtEncoder.encode(JwtEncoderParameters.from(claims)).getTokenValue();
```

## 2. Accepting tokens and authorizing?

- `oauth2ResourceServer(o -> o.jwt(...))` checks the signature and `exp`.
- A `JwtAuthenticationConverter` maps the `roles` claim to `ROLE_...` authorities.
- URL rules for coarse access (`/admin/**`), `@PreAuthorize` for data-level rules.

## 3. Common mistakes when building it yourself?

- Decoding without verifying: anyone can edit the payload.
- Tokens that live too long, with no refresh token to revoke.
- Sensitive data in the payload.

## Follow-up questions

- **How do you log out?** Revoke the refresh token; short access tokens expire on their own.
- **Where does the signing key live?** An RSA private key in Vault/KMS; other APIs only need the public key.
- **Trap:** "If you can decode the payload, it's authenticated." You must verify the signature, or anyone can change it.
