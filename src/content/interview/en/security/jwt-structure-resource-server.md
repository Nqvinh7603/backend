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

A JWT is `header.payload.signature`, three Base64URL parts, so anyone can read the payload and the signature only stops tampering. A resource server checks the signature, `iss`, `aud` and `exp` before it looks at permissions.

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

## 1. The fields in a JWT header and payload

Paste an access token into a JWT decoder and you will see these fields:

| Part | Contains |
|---|---|
| Header | `alg` (signing algorithm), `kid` (which key) |
| Payload | `iss` (issuer), `sub` (user), `aud` (which API), `exp`, `scope` |
| Signature | signature over header + payload |

Change one character of the payload and the signature no longer matches, so the API answers 401.

## 2. `JwtDecoder` checks the token before the controller runs

`BearerTokenAuthenticationFilter` takes the token from the `Authorization` header and hands it to `JwtDecoder`. The decoder reads `kid`, picks the matching public key from the IdP's JWKS, then checks the signature and the claims. For a valid token, `scope` becomes authorities that `AuthorizationFilter` compares with the endpoint's rules.

All of this needs only the public key. The API doesn't call the IdP on every request.

## 3. Without `audiences`, another API's token is accepted

```yaml
spring.security.oauth2.resourceserver.jwt:
  issuer-uri: https://idp.example.com      # finds public keys, checks iss
  audiences: orders-api                     # checks aud: issued for this API
```

Suppose `reports-api` uses the same IdP. Its tokens carry the same `iss` and the same signing key, so with only `issuer-uri` set, `orders-api` accepts them too. The `audiences` line stops that.

## Follow-up questions

- **How does `scope` become a permission?** `scope: "orders:read"` becomes the authority `SCOPE_orders:read`.
- **What if the IdP changes its signing key?** On an unknown `kid`, the resource server reloads the JWKS to get the new key.
- **Trap:** Trusting a valid signature without looking at `aud`. The signature tells you which IdP issued the token and nothing about which API it was meant for.
