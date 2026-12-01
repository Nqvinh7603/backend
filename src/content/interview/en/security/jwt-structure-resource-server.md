---
title: "What is the structure of a JWT, and how does Spring Security's OAuth2 Resource Server process one?"
level: mid
access: free
order: 320
subtopic: sessions-tokens
tags: [jwt, spring-security, resource-server, oauth2]
posts: [spring-security-rest-jwt-resource-server, xac-thuc-session-cookie-va-jwt]
related: [resource-server-jwt-validation-checklist, encoding-hashing-encryption-signing, spring-security-filter-chain-jwt-filter, spring-security-jwt-login-end-to-end]
quiz:
  question: "A Spring resource server only configures `issuer-uri`. A valid token from the same IdP but issued for a different API arrives. What happens?"
  options:
    - "It passes authentication, since nothing checks `aud`"
    - "It is rejected, since `issuer-uri` also checks `aud`"
    - "It is rejected, since a signature is only valid for one API"
    - "It is rejected, since each API has a JWKS with its own key"
  answer: 0
  why: "`issuer-uri` only finds the JWKS and checks `iss`; without `audiences` configured, a token issued for another API by the same IdP is still valid. Same IdP means same signing key, so the signature cannot tell APIs apart."
---

## Short answer

A JWT (JWS) is **`header.payload.signature`**, three **base64url** parts: **anyone can read** the payload, the signature only stops tampering. Spring Resource Server takes the token from the header, **`JwtDecoder` verifies** signature and claims, then maps `scope` to **authorities**.

```mermaid
flowchart TD
  R["Authorization: Bearer ..."] --> F["BearerTokenAuthenticationFilter"]
  F --> D["JwtDecoder: key by kid<br/>signature, exp, iss, aud"]
  D -->|"bad"| U["401 invalid_token"]
  D -->|"valid"| C["scope to SCOPE_ authority"]
  C --> Z["AuthorizationFilter checks rules"]
```

**3 points to say:**

1. The **header** holds `alg`, `kid`; the **payload** holds claims `iss`, `sub`, `aud`, `exp`, `scope`; **never put sensitive data** in the payload.
2. The minimal correct config: **`issuer-uri`** (finds JWKS, checks `iss`) + **`audiences`** (checks `aud`).
3. Bad token → **401** with `WWW-Authenticate`; valid token without permission → **403**.

## 1. What do the three parts look like?

```text
eyJhbGciOiJSUzI1NiIsImtpZCI6ImsxIn0      ← {"alg":"RS256","kid":"k1"}
.eyJpc3MiOiJodHRwczovL2lkLnNob3Audm4iLCJzdWIiOiI0MiIsImV4cCI6MTc5NTAwMDAwMH0
                                         ← {"iss":"https://id.shop.vn","sub":"42","exp":1795000000}
.MEUCIQ...                               ← RS256 signature over "header.payload"
```

| Claim | Meaning |
|---|---|
| `iss` | Who issued the token |
| `sub` | Who the token is about (user id) |
| `aud` | Which API the token is for |
| `exp`, `nbf`, `iat` | Expiry, not-before, issued-at (Unix seconds) |
| `jti` | The token's unique id, used for denylists |
| `scope` / `scp` | Permissions delegated to the client |

## 2. Which steps does a request go through?

The minimal setup is just `spring.security.oauth2.resourceserver.jwt.issuer-uri` (finds the JWKS, checks `iss`) and `audiences` (checks `aud`). The full `SecurityFilterChain` bean is in [JWT in Spring Security end to end](/en/interview/security/spring-security-jwt-login-end-to-end/).

1. `BearerTokenAuthenticationFilter` takes the token from `Authorization: Bearer ...`.
2. `JwtAuthenticationProvider` calls the `JwtDecoder`: fetches the public key by `kid` from the JWKS (cached), verifies the signature, checks `exp`, `nbf`, `iss`, `aud`.
3. `JwtAuthenticationConverter` turns `scope` into `SCOPE_...` authorities.
4. A `JwtAuthenticationToken` goes into the `SecurityContext`; `AuthorizationFilter` applies the rules.
5. Failure: **401** with `WWW-Authenticate: Bearer error="invalid_token"`; missing permission: **403**.

## Follow-up questions

- **Want the `roles` claim for `hasRole`?** `authorities-claim-name: roles` and `authority-prefix: ROLE_` (Boot properties), or configure a `JwtGrantedAuthoritiesConverter`.
- **Want a payload nobody can read?** Use JWE (encrypted tokens), or opaque tokens + introspection.
- **Trap:** "With `issuer-uri` the app calls the IdP at startup, so if the IdP is down the app won't start." Spring Security defers JWKS discovery until the first request carrying a JWT.

::::deep[Reading the user in a controller, and testing without an IdP]
```java
@GetMapping("/me")
Map<String, Object> me(@AuthenticationPrincipal Jwt jwt) {
    return Map.of("userId", jwt.getSubject(), "scopes", jwt.getClaimAsStringList("scope"));
}

// Test: no IdP needed, build a fake Jwt
mockMvc.perform(get("/orders/1").with(jwt().authorities(new SimpleGrantedAuthority("SCOPE_orders.read"))))
       .andExpect(status().isOk());
```

`jwt()` comes from `SecurityMockMvcRequestPostProcessors` and skips decoding, so tests are fast; to test verification too, run a real IdP with Testcontainers (Keycloak) for a few integration tests.

Key rotation: the IdP publishes a new key in the JWKS before signing with it; on an unknown `kid`, the decoder reloads the JWKS. So services need no redeploy when keys rotate.
::::
