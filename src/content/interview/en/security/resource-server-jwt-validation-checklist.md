---
title: "What must a resource server check when verifying a JWT, and when is self-issued HS256 enough versus an IdP?"
level: senior
access: pro_only
order: 480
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

A resource server checks the signature with an algorithm and key from its own configuration, whatever `alg` in the header says. Then it checks `exp`/`nbf`, `iss` and `aud`. With many services, use an IdP.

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

## 1. Algorithm confusion: an RS256 token turned into HS256

The attacker changes the header to `"alg": "HS256"`, writes any payload, and signs it with HMAC using your public key, which anyone can download. A server that picks the algorithm from the header uses that same public key as the HMAC secret, computes the same signature and accepts the forged token.

The fix is to state the algorithm on the server:

```java
NimbusJwtDecoder.withJwkSetUri(jwksUri).jwsAlgorithm(SignatureAlgorithm.RS256).build();
```

A token naming any other algorithm, including `none`, is rejected.

## 2. Fields to check before trusting the token

- Signature: the pinned algorithm, with the key chosen by `kid` from the JWKS.
- `exp`, `nbf`: allow at most 60 seconds of clock skew.
- `iss`: the issuer you trust.
- `aud`: names this API, so a token issued for another API doesn't work here.

A decoder built like the one above only checks the signature and the times. You have to add validators for `iss` and `aud`.

## 3. Self-issued HS256 tokens or an IdP with RS256

For one API serving your own frontend, HS256 is enough, with a random secret of at least 256 bits. Its weakness is that the verifying key is also the signing key: every service that knows the secret can issue tokens.

Once you have several services, SSO or MFA, move to an IdP. Only the IdP holds the private key, the APIs fetch public keys from the JWKS, and rotating keys by `kid` needs no API redeploy.

## Follow-up questions

- **Which claims become permissions?** `scope` becomes `SCOPE_xxx`; custom claims need a `JwtAuthenticationConverter`.
- **Why allow clock skew?** Machine clocks drift by a few seconds; with no allowance, a fresh token may be rejected.
- **Trap:** Hiding the public key doesn't stop algorithm confusion, and it leaves your other services with no key to verify tokens.
