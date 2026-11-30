---
title: "What must a resource server check when verifying a JWT, and when is self-issued HS256 enough versus an IdP?"
level: senior
access: pro
order: 440
subtopic: spring-security-oauth
tags: [jwt, resource-server, spring-security, idp]
posts: [spring-security-rest-jwt-resource-server, xac-thuc-session-cookie-va-jwt]
related: [spring-security-filter-chain-jwt-filter, jwt-revocation-logout-all-devices, oauth2-vs-oidc-authorization-code-pkce]
---

## Short answer

At minimum, check: **the signature with an algorithm and key fixed on the server** (never trust the header's `alg`), **`exp`/`nbf`** with small clock skew (≤ 60 seconds), **`iss`** is the right issuer, **`aud`** contains your API, and the key is long enough. **Self-issued HS256** is enough for one API serving its own frontend; **many services, SSO, MFA or third parties** call for an **IdP** with asymmetric keys published via JWKS.

## 1. What's on the production checklist?

- **Fixed algorithm**: block `alg: none` and **algorithm confusion**: an attacker switches RS256 to HS256 and signs with the public key (which everyone has) as the HMAC secret; a "verify by header" library accepts it.
- **Keys**: only from the trusted issuer's JWKS, selected by `kid`, cached and refreshed on an unknown `kid`; HS256 needs a secret ≥ 256 bits.
- **Claims**: `exp`, `nbf`, `iss`, `aud`; where relevant `typ` (`at+jwt`) so ID tokens aren't accepted as access tokens.
- **Automated tests** for each broken token: expired, wrong `aud`, bad signature, `alg: none`.

## 2. Configuring it in Spring Security?

```java
@Bean
JwtDecoder jwtDecoder() {
    NimbusJwtDecoder d = NimbusJwtDecoder.withIssuerLocation(issuer)
        .jwsAlgorithm(SignatureAlgorithm.RS256).build();
    d.setJwtValidator(new DelegatingOAuth2TokenValidator<>(
        JwtValidators.createDefaultWithIssuer(issuer),
        new JwtClaimValidator<List<String>>("aud", a -> a != null && a.contains("orders-api"))));
    return d;
}
```

## 3. Which claims become authorities?

- By default `JwtGrantedAuthoritiesConverter` reads `scope`/`scp`, splits on spaces and prefixes `SCOPE_` → `hasAuthority('SCOPE_orders.read')`.
- For `hasRole` with a `roles` claim: `setAuthoritiesClaimName("roles")`, `setAuthorityPrefix("ROLE_")`.
- **Don't put roles in `scope`**: scopes are what the user delegated to the client.
- **When issuing tokens**, don't dump `getAuthorities()` into a claim: since Spring Security 7 that list also contains MFA factor authorities like `FACTOR_PASSWORD`. Select claims per the token contract and test their content.

## 4. Self-issued HS256 or an IdP?

| Criterion | Self-issued HS256 | IdP + JWKS |
|---|---|---|
| Who can sign | Every verifier | Only the IdP holding the private key |
| Secret leaked in one service | The whole system is exposed | No impact |
| Key rotation | Redeploy | By `kid`, no deploy |
| MFA, SSO | Build it yourself | Built in (Keycloak, Auth0, Cognito) |
| Cost | Low | One more system to operate |

## Summary

- Algorithm and key fixed server-side; never trust the `alg` header.
- Check `exp`, `nbf`, `iss`, `aud`.
- Scope ≠ role; select claims carefully when issuing.
- One API + its own frontend: HS256 suffices; many services/SSO: an IdP.

## Follow-up questions

- **What if the IdP goes down?** Resource servers verify offline with cached JWKS and keep working; only logins are affected.
- **The most-skipped claim?** `aud`: without it, a token issued for service A works on service B.
- **Opaque tokens?** `opaqueToken()` + introspection, caching results for a few tens of seconds.
- **Trap:** "If it decodes and isn't expired, it's valid." Decoding isn't verifying.
