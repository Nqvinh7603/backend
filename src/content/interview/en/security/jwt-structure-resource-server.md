---
title: "What is the structure of a JWT, and how does Spring Security's OAuth2 Resource Server process one?"
level: mid
access: pro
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
  wrong:
    - "`issuer-uri` only covers the signing keys, `iss` and expiry. `aud` is checked only when you configure it."
    - "The signature only proves the IdP issued the token, not which API it is for. That is the job of `aud`."
    - "The JWKS belongs to the IdP, not to each API. Every API of that IdP verifies with the same key set."
---

## Short answer

A JWT is **`header.payload.signature`**, three **base64url** parts: **anyone can read** the payload, the signature only stops tampering. A resource server must check **the signature, `iss`, `aud`, `exp`**.

```mermaid
flowchart TD
  R["Authorization: Bearer ..."] --> F["BearerTokenAuthenticationFilter"]
  F --> D["JwtDecoder: key by kid<br/>signature, exp, iss, aud"]
  D -->|"bad"| U["401 invalid_token"]
  D -->|"valid"| C["scope to SCOPE_ authority"]
  C --> Z["AuthorizationFilter checks rules"]
```

**3 points to say:**

1. Keep sensitive data out of the payload.
2. Configure both `issuer-uri` and `audiences`.
3. Bad token: 401; missing permission: 403.

## 1. What do the three parts look like?

Like an envelope with a tamper seal: what's written on the outside anyone can read, the seal only shows nobody opened and changed it.

| Part | Contains |
|---|---|
| Header | `alg` (signing algorithm), `kid` (which key) |
| Payload | `iss` (issuer), `sub` (user), `aud` (which API), `exp`, `scope` |
| Signature | signature over header + payload |

## 2. How do you configure a Spring Resource Server?

```yaml
spring.security.oauth2.resourceserver.jwt:
  issuer-uri: https://idp.example.com      # finds public keys, checks iss
  audiences: orders-api                     # checks aud: issued for this API
```

Without `audiences`, a token issued for another API on the same IdP is still accepted, since it uses the same signing key.

## Follow-up questions

- **How does `scope` become a permission?** Spring maps it to a `SCOPE_xxx` authority.
- **What if the signing key changes?** The resource server reloads the JWKS by `kid`.
- **Trap:** "`issuer-uri` alone is enough." Without checking `aud`, tokens for other APIs get through.
