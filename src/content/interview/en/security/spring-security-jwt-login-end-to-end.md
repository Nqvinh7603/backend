---
title: "How do you implement JWT authentication and authorization in Spring Security end to end?"
level: mid
access: pro
order: 440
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
    - "Forget one controller and that endpoint is unprotected, and URL rules or `@PreAuthorize` have no user to check."
    - "The payload is plain Base64URL, so a client can edit `sub` or the role. Only the signature check proves you issued the token."
---

## Short answer

`/auth/login` checks the password and issues a token with `JwtEncoder`. The other APIs accept it through `oauth2ResourceServer(o -> o.jwt(...))` and authorize with URL rules and `@PreAuthorize`. Spring Security ships both halves.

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

## 1. `/auth/login` checks the password and issues an access token

`AuthenticationManager` loads the user and compares the password with the hash in the DB. A wrong password throws, and no token is created. A right one leads to the code below, which puts the username, roles and a 15-minute expiry into a JWT that `JwtEncoder` signs.

```java
Authentication auth = authManager.authenticate(new UsernamePasswordAuthenticationToken(user, pass));
JwtClaimsSet claims = JwtClaimsSet.builder().subject(auth.getName())
    .expiresAt(Instant.now().plus(15, MINUTES)).claim("roles", roles(auth)).build();
return jwtEncoder.encode(JwtEncoderParameters.from(claims)).getTokenValue();
```

## 2. The resource server verifies the token and maps authorities

When `GET /orders` arrives with an `Authorization: Bearer ...` header, Spring Security's own filter calls `JwtDecoder` to check the signature and `exp`. A bad token gets a 401 before it reaches the controller.

By default Spring only reads authorities from the `scope` or `scp` claim. The token above uses `roles`, so you configure a `JwtAuthenticationConverter` to turn them into `ROLE_...` authorities. URL rules then guard whole areas such as `/admin/**`, and `@PreAuthorize` handles rules that depend on the data.

## 3. Common security mistakes with self-issued JWTs

- Decoding without verifying: a client edits `roles` in the payload and becomes an admin.
- Tokens that live for days: a leaked one works until it expires. Keep them short and add a refresh token you can revoke.
- Phone numbers or addresses in the payload: it is only Base64URL, so anyone holding the token can read it.

## Follow-up questions

- **How do you log out?** Revoke the refresh token; short access tokens expire on their own.
- **Where does the signing key live?** An RSA private key in Vault/KMS; other APIs only need the public key.
- **Trap:** Forget the converter and the token is still valid, but the user has no roles, so every `hasRole` check returns 403.
