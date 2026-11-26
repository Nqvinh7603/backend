---
title: "What must a resource server check when verifying a JWT, and when is self-issued HS256 enough versus an IdP?"
level: senior
access: pro
order: 180
tags: [jwt, resource-server, spring-security, idp]
posts: [spring-security-rest-jwt-resource-server, xac-thuc-session-cookie-va-jwt]
related: [spring-security-filter-chain-jwt-filter, jwt-revocation-logout-all-devices, oauth2-vs-oidc-authorization-code-pkce]
---

## Short answer

At minimum: the signature, with algorithm and key fixed on the server side (never trust the header's `alg`), `exp`/`nbf` with a small clock skew (≤ 60 seconds), the right `iss`, an `aud` containing your API, and an adequate key length. Self-issued HS256 is enough for one API serving its own frontend; with many services, SSO, MFA or third parties, use an IdP with asymmetric keys published via JWKS.

## Deep dive

### Production checklist

- **Fixed algorithm**: blocks `alg: none` and algorithm confusion — an attacker switches RS256 to HS256 and signs with the public key (which everyone has) as the HMAC secret; a library that "verifies per header" accepts it.
- **Keys**: only from the trusted issuer's JWKS, selected by `kid`, cached and refreshed on an unknown `kid`; HS256 needs a secret of ≥ 256 bits.
- **Claims**: `exp`, `nbf`, `iss`, `aud`; where relevant `typ` (`at+jwt`) so an ID token isn't accepted as an access token.
- **Automated tests** for each broken-token case: expired, wrong `aud`, bad signature, `alg: none`.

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

### Which claim becomes an authority?

By default `JwtGrantedAuthoritiesConverter` reads `scope`/`scp`, splits on spaces and adds the `SCOPE_` prefix → `hasAuthority('SCOPE_orders.read')`. For `hasRole` with a `roles` claim: `setAuthoritiesClaimName("roles")`, `setAuthorityPrefix("ROLE_")`. Don't put roles into `scope` — scopes are what the user delegated to the client.

When issuing tokens, don't dump `getAuthorities()` straight into a claim: since Spring Security 7 that list also contains MFA factor authorities such as `FACTOR_PASSWORD`, which distorts the claim and bloats the token. Select exactly what the token contract needs and test the claim contents.

### Self-issued HS256 or an IdP?

With HS256, every verifier can also sign: a secret leaked from one service compromises the whole system. An IdP (Keycloak, Auth0, Cognito) holds the private key, rotates keys by `kid` without deploys, and provides MFA and SSO — at the cost of one more system to operate.

## Tips & follow-ups

- Follow-up: "What if the IdP goes down?" → resource servers keep verifying offline with cached JWKS; only new logins are affected.
- Strong point: mention `aud` — many systems skip it, so a token issued for service A works on service B.
- Mention opaque tokens: `opaqueToken()` + introspection, caching results for tens of seconds.
- **Common misconception:** "If it decodes and hasn't expired, it's valid" — decoding is not verifying.
