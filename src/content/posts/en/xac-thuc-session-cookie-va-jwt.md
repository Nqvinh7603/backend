---
title: "Authentication: Basic, API keys, session cookies and JWT"
description: "Basic auth, API keys, session cookies with the right security flags, where to keep tokens in a browser, JWT anatomy and pitfalls, refresh token rotation, token revocation, passkeys (WebAuthn) and Spring Security 7 on Spring Boot 4."
date: 2026-11-18
area: security
level: senior
access: pro
kind: concept
series: backend-advanced
tags: [authentication, session-cookie, jwt, refresh-token, spring-security]
---

> **Backend security** series: [1. Encoding, hashing, encryption and signatures](/en/posts/ma-hoa-hash-va-chu-ky-so) · [2. Storing passwords and encrypting personal data](/en/posts/luu-mat-khau-va-ma-hoa-du-lieu-ca-nhan) · [3. Web attacks and the OWASP Top 10](/en/posts/tan-cong-web-va-owasp-top-10) · **4. Authentication: sessions, cookies and JWT** · [5. Authorization, SSO and OAuth2](/en/posts/phan-quyen-rbac-sso-va-oauth2)

:::summary
```mermaid
flowchart LR
  L["Login: password or passkey"] --> S["Session id in an HttpOnly cookie"]
  L --> J["Short-lived access JWT + refresh token"]
  S --> R["Server checks the store: instant revocation"]
  J --> V["Server checks the signature: revocation by TTL"]
```

- **401** = not authenticated (logging in again helps); **403** = we know who you are, but you lack permission.
- **Session cookie**: a random id, revocable instantly; set `HttpOnly`, `Secure`, `SameSite`, `__Host-`.
- A **JWT** is signed, not encrypted; the server pins the algorithm and checks `iss`, `aud`, `exp`.
- Revoking a JWT early needs state: 5–15-minute access tokens + **rotating refresh tokens**.
- A token in `localStorage` is one XSS bug away from theft. Web apps use a BFF; **passkeys** replace passwords and resist phishing.

**Read on if:** you are choosing between sessions and JWT.
:::

::::sheet
### Authentication and authorization
Authentication proves "I am X"; authorization decides what X may do. Two jobs, **two status codes**.

| Code | Meaning |
| --- | --- |
| 401 | Not authenticated, logging in helps |
| 403 | We know who you are, no permission |

### Session cookies
The server keeps the session data; the browser holds only a **random id** in a cookie. Deleting the session logs out instantly; change the id at login to stop session fixation.

- `HttpOnly`: JavaScript can't read it
- `Secure`: sent over HTTPS only
- `SameSite`: reduces CSRF
- `__Host-`: subdomains can't overwrite it

### Where credentials live in the browser
Whatever JavaScript can read, **XSS** can read too. Web apps should use a **BFF**: tokens stay on the server, the browser gets only an `HttpOnly` cookie.

| Storage | JS can read | Sent automatically |
| --- | --- | --- |
| `HttpOnly` cookie | No | Yes |
| `sessionStorage` | Yes | No |
| `localStorage` | Yes | No |

### JWT: signed, not encrypted
A **JWT** is a self-describing signed token: the server checks signature and expiry without a store lookup. The payload is just Base64url, readable by anyone.

```mermaid
flowchart TD
  T["header.payload.signature"] --> A{"Algorithm pinned by server?"}
  A -->|"No"| X["Reject: alg none, algorithm confusion"]
  A -->|"Yes"| S["Verify signature"]
  S --> C["Check iss, aud, exp"]
  C --> OK["Trust the claims"]
```

### Revocation and refresh tokens
A JWT can't be revoked early without adding state. Access tokens live 5–15 minutes; **refresh tokens rotate** with reuse detection.

| Revocation | Delay |
| --- | --- |
| Short TTL | Up to the TTL |
| Denylist by `jti` | Instant, Redis lookup |
| Token version `ver` | Instant for the whole user |

### Sessions or JWT
Session + Redis is simple and revokes instantly; **JWT** suits many services and client types but has many configuration traps.

- Monolith or a few services: session + Redis
- Many services, mobile, an auth server: short-lived JWT
- Log out everywhere: token version
- Session + Redis adds under 1 ms per request

### Remember
- Basic auth sends the password every request; internal use over TLS only.
- API keys: the server stores only a hash.
- Sessions need both idle and absolute timeouts.
- Since Spring Security 6 (still true in 7), the SecurityContext isn't saved to the session automatically.
- Passkeys: the server stores only a public key; Spring Security 7 enables them with `http.webAuthn(...)`.
### Interview points
- Are sessions really hard to scale? → No, Spring Session + shared Redis.
- What is algorithm confusion? → The token picks its algorithm; the server must pin it.
- Revoke a JWT before expiry how? → Denylist `jti`, token version or `sid`.
### Common mistakes
- Storing tokens in `localStorage`: one XSS bug and the account is gone.
- Verifying only the signature, skipping `aud`, `iss`, `exp`.
- Rotating refresh tokens with no grace period, logging out real users.
::::

::::lab
**Task:** `auth-service` issues a 5-minute JWT, `gateway` (Spring Cloud Gateway) checks the signature and `exp`, then passes `sub` down to `wallet-service`; only the account owner can read the balance (Phase 4).

**Write yourself:** token signing, resource server, `X-User-Id` filter, owner check · **Agent may help with:** poms, routes, sample users, curl script.

1. Write `POST /login`: check the password, sign an HS256 JWT with `sub`, `exp`, `jti`.
2. Configure `gateway`: `/auth/**` open, everything else requires a Bearer JWT, the decoder shares the secret.
3. Write a `GlobalFilter` that drops the client's `X-User-Id` and sets it from the verified `sub`.
4. While `wallet-service` trusts `{id}` only, Binh's token on `/accounts/1/balance` shows An's balance (IDOR).
5. Fix: compare `account.owner` with `X-User-Id` (mismatch `403`, missing `401`), curl again.
6. Change `sub` in Binh's token payload to `An`, keep the signature, call again.

### What you should see
```text
owner-check=false, Binh token -> {"accountId":1,"balance":1000.00} 200
An   token -> 200 {"accountId":1,"balance":1000.00}
Binh token -> 403
Binh token + X-User-Id: An -> 403
no token   -> 401
tampered   -> HTTP/1.1 401 Unauthorized WWW-Authenticate: Bearer error="invalid_token", error_description="Failed to validate the token"
```

### Break it
Set the TTL to 60 seconds, call `POST /auth/logout` (`204`), then reuse the token: after logout `200`, exp+30s still `200`, only exp+65s `401`, because the decoder allows 60 seconds of clock skew by default.

### Questions the agent asks you
- To make logout take effect at once, what do you add, and what does each request pay?
- Why may `wallet-service` trust `X-User-Id`, and what must the infrastructure guarantee?
- A third service must verify tokens: keep sharing the HS256 secret or change how you sign?
::::

## 1. The problem

A SPA stores a 30-day JWT in `localStorage`. A compromised npm package ships the tokens of **12,000 users** off to an attacker. "Log out" does nothing: the tokens have 29 days left and the server has no way to revoke them.

## 2. Key idea

Every post-login credential is a **bearer** credential: whoever holds it can use it. Two questions decide safety: can JavaScript read it, and does the server keep state to revoke it? A session id is a parking ticket, with the car in the lot; a JWT is a stamped name badge anyone can read, and the guard only checks the stamp.

| Kind | Server keeps | Revocation | Where it usually breaks |
| --- | --- | --- | --- |
| Session cookie | the whole session | instant | missing cookie flags, id not rotated on login |
| JWT | only the signing key | needs extra state | no `aud` check, algorithm chosen by the token, stored in `localStorage` |
| Passkey | a public key | delete the credential | the recovery path when a device is lost |

### 2.1 Which to choose?

| Approach | Use when | Don't use when |
| --- | --- | --- |
| Session + Redis | a monolithic web app, a few services trusting one store | many teams and services without a shared store |
| Short access JWT + rotating refresh | many services, mobile, an existing auth server | a single web app: extra traps for no gain |
| BFF + `HttpOnly` cookie | SPAs that must call token-protected APIs | |
| Passkeys (WebAuthn) | replacing passwords for end users | machine to machine |

### 2.2 JWT and refresh-token traps

- **`alg: none`, algorithm confusion**: let the token pick the algorithm and an attacker switches RS256 to HS256 and signs with the public key. The server **pins** the algorithm.
- **Signature-only checks**: a valid signature proves who issued the token, not that it's meant for **you**. Check `aud`.
- **Rotating refresh tokens**: each use invalidates the old token; a used token showing up again revokes the whole **family**. You need a grace period of a few tens of seconds, or a network drop while receiving the response logs real users out.

## 3. In Spring Security 7 (Spring Boot 4)

```java
@Bean
SecurityFilterChain api(HttpSecurity http) throws Exception {
    http.securityMatcher("/api/**")
        .csrf(c -> c.disable())          // safe only because the credential is a Bearer header, not a cookie
        .sessionManagement(s -> s.sessionCreationPolicy(SessionCreationPolicy.STATELESS))
        .authorizeHttpRequests(a -> a.anyRequest().authenticated())
        .oauth2ResourceServer(o -> o.jwt(Customizer.withDefaults()));
    return http.build();
}
// application.properties
// spring.security.oauth2.resourceserver.jwt.issuer-uri=https://auth.example.dev
// spring.security.oauth2.resourceserver.jwt.audiences=booking-api
// spring.security.oauth2.resourceserver.jwt.jws-algorithms=ES256
// token aud=notification-api -> 401; alg none -> 401; expired 2 minutes ago -> 401
```

Sessions for web: `server.servlet.session.cookie.name=__Host-SID`, `http-only=true`, `secure=true`, `same-site=lax`, Spring Session with Redis. A hand-written login must call `securityContextRepository.saveContext(...)`. Passkeys: `http.webAuthn(...)`.

::::deep[Where to keep credentials in the browser]
| | `HttpOnly` cookie | sessionStorage | localStorage |
| --- | --- | --- | --- |
| Sent automatically | yes | no | no |
| Readable by JavaScript | no | yes | yes |
| Main risk | CSRF (blocked by `SameSite`, CSRF tokens) | XSS | XSS, lives forever |

Anything JavaScript can read, XSS can read too. SPAs should go through a **BFF** (backend for frontend): the BFF holds tokens, the browser only has a `__Host-` `HttpOnly` cookie. Logging in must rotate the session id to block session fixation.
::::

## 4. Working with AI

**Give the AI:** the `SecurityFilterChain`, MockMvc tests for 401/403/tampered tokens, migrating old `.and()` config to the lambda DSL.

**Check in AI-written code:**

- [ ] The algorithm is pinned on the server, never read from the token's `alg`.
- [ ] `aud` is checked, not just the signature and `exp`.
- [ ] No tokens in `localStorage`; session cookies have `HttpOnly`, `Secure`, `SameSite`.
- [ ] Refresh tokens are stored hashed and rotated, with tests for reuse detection and the grace period.

## 5. Exercises

### Exercise 1: An AI-written `JwtDecoder`

The AI says "secure: ES256 is pinned, signature and expiry are checked". The same auth server also issues tokens for `notification-api`.

```java
@Bean
JwtDecoder jwtDecoder() {
    return NimbusJwtDecoder
        .withJwkSetUri("https://auth.example.dev/.well-known/jwks.json")
        .jwsAlgorithm(SignatureAlgorithm.ES256)
        .build();
}
```

Find the bug, name a test that proves it, fix it.

::::deep[Solution to Exercise 1]
Neither `iss` nor `aud` is checked: a token issued for `notification-api` has a valid signature and hasn't expired, so `booking-api` accepts it.

Test: sign a token with `aud = notification-api` using a test key in a fake JWKS, call `/api/flights`, expect `401`; the code above returns `200`.

Fix: `decoder.setJwtValidator(new DelegatingOAuth2TokenValidator<>(JwtValidators.createDefaultWithIssuer(issuer), new JwtClaimValidator<List<String>>("aud", aud -> aud.contains("booking-api"))))`, or just use the `issuer-uri` + `audiences` properties.
::::

### Exercise 2: Mass logouts

After enabling refresh-token reuse detection, "randomly logged out" tickets go from 5 to 300 a day, 80% from Android on 4G. Logs show `reuse detected` 1–3 seconds after a successful refresh, same device, same IP. Attack or design bug?

::::deep[Solution to Exercise 2]
A design bug: the app loses the network while receiving the response; the server has already marked `r1` used and issued `r2`, the client never got it and resends `r1`, and the whole family is revoked. Two SPA tabs refreshing at once do the same.

15 minutes: switch reuse detection to log-only with a feature flag. Root fix: a grace period of a few tens of seconds that returns the same `r2`; the client runs one refresh at a time. Mark tokens used with `UPDATE ... WHERE token_hash = ? AND used_at IS NULL` and check the row count.
::::

## Summary

- 401 is unauthenticated, 403 is missing permission.
- Session cookies with all four flags, id rotated at login.
- JWT: pin the algorithm, check `iss`, `aud`, `exp`.
- Short access tokens + rotating refresh tokens with a grace period.
- No tokens in `localStorage`; SPAs use a BFF.

Read more: [Spring Security for REST APIs](/en/posts/spring-security-rest-jwt-resource-server).

## Useful phrases for interviews

- "A 401 means we don't know who you are; a 403 means we know, and the answer is no."
- "An API key is a bearer secret, so we store only its hash and scope it narrowly."
- "We rotate the session ID on login to shut down session fixation."
- "Sessions scale fine once they live in Redis; the real trade-off is revocation versus a shared dependency."
- "A JWT is signed, not encrypted, so nothing sensitive goes in the payload."
- "The server pins the algorithm; the token never gets to choose it."
- "A valid signature tells you who issued the token, the audience claim tells you it's meant for you."
- "Access tokens are short-lived and refresh tokens rotate, so a stolen refresh token gets detected on reuse."
- "In the browser, tokens stay behind a backend-for-frontend and the page only sees an HttpOnly cookie."
- "Log out everywhere is a token-version bump, so the revocation delay is our cache TTL, not the token TTL."
- "Passkeys are bound to the origin, so a phishing page can't get a valid signature."
