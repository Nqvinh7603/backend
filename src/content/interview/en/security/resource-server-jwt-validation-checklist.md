---
title: "What must a resource server check when verifying a JWT, and when is self-issued HS256 enough versus an IdP?"
level: senior
access: pro_only
order: 440
subtopic: spring-security-oauth
tier: extended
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
  wrong:
    - "The attacker signs the token, so they set any `exp` they like. `exp` only limits the life of real tokens."
    - "A public key is meant to be published, and other services need the JWKS to verify. The bug is trusting the header's `alg`."
    - "The attacker writes the payload, so they can fill in the right `aud`. The forged signature still passes."
---

## Short answer

Check **the signature with an algorithm and key fixed on the server** (don't trust `alg` in the header), **`exp`/`nbf`**, **`iss`** and **`aud`**. Many services or SSO: use an **IdP** with JWKS.

```mermaid
flowchart TD
  T["Incoming JWT"] --> A["Pinned algorithm<br/>block alg none"]
  A --> K["Key from JWKS by kid"]
  K --> C["exp, nbf, skew ≤ 60s"]
  C --> I["iss correct, aud has API"]
  I --> OK["Build Authentication"]
```

**3 points to say:**

1. Pin the algorithm, blocking RS256-to-HS256 swaps.
2. Keys come from the trusted issuer's JWKS.
3. With HS256 every verifier can also sign.

## 1. What is algorithm confusion?

Like checking a stamp but letting the submitter choose how it's checked: they pick whatever suits them. If the server takes the algorithm from the header, an attacker switches RS256 to HS256 and signs with the public key (which is public) as the secret.

```java
NimbusJwtDecoder.withJwkSetUri(jwksUri).jwsAlgorithm(SignatureAlgorithm.RS256).build();
```

## 2. What's on the production checklist?

- Signature: pinned algorithm, key by `kid` from JWKS.
- `exp`, `nbf` with ≤ 60 seconds of clock skew.
- `iss` is the right issuer, `aud` is this API.
- With HS256, a secret of ≥ 256 bits.

## 3. Self-issued HS256 or an IdP?

| | Self-issued HS256 | IdP + RS256 |
|---|---|---|
| Fits | one API + your own frontend | many services, SSO, MFA |
| Risk | one leaked service can sign tokens | only the IdP holds the private key |
| Key rotation | needs a deploy | by `kid`, no deploy |

## Follow-up questions

- **Which claims become permissions?** `scope` becomes `SCOPE_xxx`; custom claims need a `JwtAuthenticationConverter`.
- **Why allow clock skew?** Machine clocks drift a few seconds; without it fresh tokens may be rejected.
- **Trap:** "Hiding the public key stops the attack." The public key is public by design; pin the algorithm.
