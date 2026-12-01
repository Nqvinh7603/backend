---
title: "What must a resource server check when verifying a JWT, and when is self-issued HS256 enough versus an IdP?"
level: senior
access: pro
order: 440
subtopic: spring-security-oauth
tags: [jwt, resource-server, spring-security, idp]
posts: [spring-security-rest-jwt-resource-server, xac-thuc-session-cookie-va-jwt]
related: [spring-security-filter-chain-jwt-filter, jwt-revocation-logout-all-devices, oauth2-vs-oidc-authorization-code-pkce, spring-security-jwt-login-end-to-end]
quiz:
  question: "A resource server verifies RS256 but picks the algorithm from the header's `alg`. An attacker sets `alg` to HS256 and signs with the public key. How do you stop it?"
  options:
    - "Check `exp` more strictly, with zero clock skew"
    - "Keep the public key secret and do not publish JWKS"
    - "Add an `aud` claim to every token"
    - "Pin the algorithm on the server: `jwsAlgorithm(RS256)`"
  answer: 3
  why: "Algorithm confusion: the server uses the public key as the HMAC secret, so the forged signature matches. The server must fix the algorithm and key and not trust the header; the public key is public anyway, so hiding it solves nothing."
---

## Short answer

You must check **the signature with an algorithm and key fixed on the server** (never trust `alg` from the header), **`exp`/`nbf`** with clock skew ≤ 60 seconds, **`iss`** and **`aud`**. **Self-issued HS256** is enough for one API + your own frontend; **many services, SSO, MFA, third parties** call for an **IdP** + JWKS.

```mermaid
flowchart TD
  T["Incoming JWT"] --> A["Pinned algorithm<br/>block alg none"]
  A --> K["Key from JWKS by kid"]
  K --> C["exp, nbf, skew ≤ 60s"]
  C --> I["iss correct, aud has API"]
  I --> OK["Build Authentication"]
```

**3 points to say:**

1. **Algorithm confusion**: switch RS256 to HS256 and sign with the public key; block it by **pinning the algorithm** (`jwsAlgorithm(RS256)`).
2. Take keys only from the **trusted issuer's JWKS**, chosen by `kid`; HS256 needs a secret **≥ 256 bits**; add a `JwtClaimValidator` for `aud`.
3. With HS256 every verifier **can also sign**, so one leaked service leaks the whole system; an **IdP** keeps the private key and rotates by `kid` without redeploys.

## 1. What's on the production checklist?

- **Fixed algorithm**: block `alg: none` and **algorithm confusion**: an attacker switches RS256 to HS256 and signs with the public key (which everyone has) as the HMAC secret; a "verify by header" library accepts it.
- **Keys**: only from the trusted issuer's JWKS, selected by `kid`, cached and refreshed on an unknown `kid`; HS256 needs a secret ≥ 256 bits.
- **Claims**: `exp`, `nbf`, `iss`, `aud`; where relevant `typ` (`at+jwt`) so ID tokens aren't accepted as access tokens.
- **Automated tests** for each broken token: expired, wrong `aud`, bad signature, `alg: none`.

In Spring: pin the algorithm with `NimbusJwtDecoder...jwsAlgorithm(RS256)` and add a `JwtClaimValidator` for `aud`. The full `JwtDecoder` bean is in [JWT in Spring Security end to end](/en/interview/security/spring-security-jwt-login-end-to-end/).

## 2. Which claims become authorities?

- By default `JwtGrantedAuthoritiesConverter` reads `scope`/`scp`, splits on spaces and prefixes `SCOPE_` → `hasAuthority('SCOPE_orders.read')`.
- For `hasRole` with a `roles` claim: change the claim name and set the `ROLE_` prefix on the converter.
- **Don't put roles in `scope`**: scopes are what the user delegated to the client.
- **When issuing tokens**, select claims per the token contract (Spring Security 7 adds `FACTOR_PASSWORD` to `getAuthorities()`) and test their content.

## 3. Self-issued HS256 or an IdP?

| Criterion | Self-issued HS256 | IdP + JWKS |
|---|---|---|
| Who can sign | Every verifier | Only the IdP holding the private key |
| Secret leaked in one service | The whole system is exposed | No impact |
| Key rotation | Redeploy | By `kid`, no deploy |
| MFA, SSO | Build it yourself | Built in (Keycloak, Auth0, Cognito) |
| Cost | Low | One more system to operate |

## Follow-up questions

- **What if the IdP goes down?** Resource servers verify offline with cached JWKS and keep working; only logins are affected.
- **The most-skipped claim?** `aud`: without it, a token issued for service A works on service B.
- **Opaque tokens?** `opaqueToken()` + introspection, caching results for a few tens of seconds.
- **Trap:** "If it decodes and isn't expired, it's valid." Decoding isn't verifying.
