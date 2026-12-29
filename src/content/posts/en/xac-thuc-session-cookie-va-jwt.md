---
title: "Authentication: Basic, API keys, session cookies and JWT"
description: "The tokens of 12,000 people were stolen, and the log out button did nothing. From there we go through session cookies and JWT: which one you can revoke at once, what to check in a JWT, where to keep it in a browser, and when to pick which."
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
For one web app or a handful of services, keep sessions in Redis and give the browser only an id in an `HttpOnly` cookie; deleting the session logs the user out at once. With mobile apps or many services, use JWTs that live 5 to 15 minutes plus a refresh token. Every JWT needs its algorithm, `iss`, `aud` and `exp` checked, and none of them belong in `localStorage`.
:::

::::sheet
### Authentication and authorization: 401 and 403
Authentication establishes who is calling, authorization decides what they may do. Each has its own status code.

| Code | Meaning |
| --- | --- |
| 401 | Not authenticated, log in again |
| 403 | We know who you are, but you lack permission |

### Logging in with session cookies
The server keeps the session data and the browser holds only a random id in a cookie. Deleting the session logs the user out at once. Change the id at login to prevent **session fixation**.

- `HttpOnly`: JavaScript can't read it
- `Secure`: sent over HTTPS only
- `SameSite`: reduces CSRF
- `__Host-`: subdomains can't overwrite it

### Where to store tokens in the browser
Whatever JavaScript can read, an XSS attack can read too. A web app should have its own backend (**BFF**) that holds the tokens, while the browser gets only an `HttpOnly` cookie.

| Storage | JS can read | Sent automatically |
| --- | --- | --- |
| `HttpOnly` cookie | No | Yes |
| `sessionStorage` | Yes | No |
| `localStorage` | Yes | No |

### Validating a JWT: algorithm, signature, iss, aud, exp
A **JWT** carries its own data and signature, so the server can check it without a database lookup. The payload is not encrypted, so anyone can read it.

```mermaid
flowchart TD
  T["header.payload.signature"] --> A{"Algorithm pinned by server?"}
  A -->|"No"| X["Reject: alg none, algorithm confusion"]
  A -->|"Yes"| S["Verify signature"]
  S --> C["Check iss, aud, exp"]
  C --> OK["Trust the claims"]
```

### Revoking JWTs and rotating refresh tokens
To revoke a JWT early, the server has to store some state. Access tokens should live 5–15 minutes, with a single-use **refresh token**.

| Revocation | Delay |
| --- | --- |
| Short TTL | Up to the TTL |
| Denylist by `jti` | Instant, Redis lookup |
| Token version `ver` | Instant for the whole user |

### When to choose sessions or JWT
Sessions in Redis are simple and can be revoked at once. JWT suits many services and client types but is easy to misconfigure.

- Monolith or a few services: session + Redis
- Many services, mobile, an auth server: short-lived JWT
- Log out everywhere: token version
- A Redis session lookup adds under 1 ms per request

### Remember
- Basic auth sends the password with every request, so use it only internally over TLS.
- For API keys, the server stores only a hash.
- Sessions need both idle and absolute timeouts.
- Since Spring Security 6, a login endpoint you write must save the SecurityContext to the session itself.
- For passkeys, the server stores only a public key. Spring Security enables them with `http.webAuthn(...)`.
### Interview points
- Are sessions hard to scale? → No, all servers share the sessions in Redis.
- What is algorithm confusion? → An attacker changes the algorithm named in the token, so the server must pin it.
- How do you revoke a JWT early? → Use a `jti` denylist, a token version or `sid`.
### Common mistakes
- Storing tokens in `localStorage`, where one XSS bug is enough to leak them.
- Verifying only the signature, skipping `aud`, `iss`, `exp`.
- Rotating refresh tokens with no grace period, which logs out real users.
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

A team builds a ticket booking SPA. After login the server returns a JWT that is valid for 30 days, and the web app puts it in `localStorage`. Then an npm package turns out to carry someone else's code, and the tokens of 12,000 users are sent away. The team asks everyone to log out and log in again. The thief still gets in, because the tokens have 29 days left and the server stores nothing that would let it cancel a single token.

## Sessions and JWT differ in how you revoke them

After login, the browser has to hold something that lets the server recognise you next time, and whoever holds it is treated as you. There are two kinds, and they differ in whether the server remembers anything about you.

```mermaid
flowchart LR
  L["Login: password or passkey"] --> S["Session id in an HttpOnly cookie"]
  L --> J["Short-lived access JWT + refresh token"]
  S --> R["Server checks the store: instant revocation"]
  J --> V["Server checks the signature: revocation by TTL"]
```

With a session, the server keeps the record of your login and the browser only keeps a random id in a cookie. Each request sends that id, and the server looks up the record to know who you are. When you log out, the server deletes the record and the id stops working from that moment.

A JWT carries the information inside the token, together with the server's signature. The server only has to check the signature and the expiry date to accept it, with no database lookup. That is also why a token that has been issued can't be revoked before it expires. That team's log out button only deleted the copy on the user's machine.

The signature only reveals whether the token was changed. The content of a JWT is Base64url and anyone holding it can read it, so keep phone numbers and emails out of it.

## Session cookies with Redis for a single web app

For a single web app I would pick sessions. Many people avoid them because they heard sessions don't work with several servers. Put them in Redis with Spring Session and every server can read them, at less than 1 ms extra per request.

The part that goes wrong is the cookie. `HttpOnly` keeps the id away from JavaScript, `Secure` sends it over HTTPS only, and `SameSite=Lax` stops the browser from attaching it when another site sends a POST to yours. If the name starts with `__Host-`, a subdomain can't overwrite it. In Spring Boot these live under `server.servlet.session.cookie.*`.

The session id has to change at login. Otherwise an attacker plants an id in the victim's browser, waits for them to log in and shares the session, which is called session fixation. Spring Security's `formLogin` changes it for you. If you write your own login endpoint, that job is yours, and you also have to call `securityContextRepository.saveContext(...)`, because Spring stopped saving it automatically in version 6.

## JWT and refresh tokens for many services and mobile

Ten services from several teams can hardly share one session store, and a mobile app calls the API directly. This is where a JWT saves work, provided it is short-lived: 5 to 15 minutes. When it expires, the client presents a refresh token to get a new one, and refresh tokens are stored in the database, so you can cancel them. The details are in [the post on refresh token rotation](https://steelreed.com/en/posts/refresh-token-xoay-vong-va-phan-quyen-spring/).

Sometimes you need to block someone right now and can't wait 15 minutes. Then the server has to store state again: put the token's `jti` on a blocklist in Redis, or raise the user's token version so that every device is logged out at once. Each request now needs a lookup, which is almost a session again. So with a single web app, choosing JWT means more to configure and almost no benefit.

## Checking the JWT algorithm and aud in Spring Security

Checking JWTs in Spring Security 7 takes no more than this:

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

The `jws-algorithms` line is there because a token states its own algorithm in its header. If the server believes it, an attacker can write `alg: none`, or change RS256 to HS256 and sign with your own public key. The server has to decide the algorithm in advance.

The `audiences` line is forgotten more often. A valid signature only tells you that the auth server issued this token. Who it was issued for is in the `aud` claim. If `booking-api` also accepts tokens meant for `notification-api`, one service that leaks a token is enough for an attacker to use it on the others.

## Where an SPA stores its token: localStorage or a BFF

Anything your JavaScript can read, malicious code on the page can read too, so neither `localStorage` nor `sessionStorage` is a good place. I would put a small backend between the browser and the API (a backend for frontend, or BFF). It holds the token, and the browser only has an `HttpOnly` cookie. Malicious code can still call the API while the page is open, but it can't take the token and keep using it for the next 29 days.

Two older kinds still have their place. Basic auth sends the password with every request, so keep it for internal use over TLS. API keys suit machines calling machines, and the server stores only a hash of the key. For end users, passkeys are worth using instead of passwords, because the key is tied to the exact domain and a fake site can't trick anyone, as long as you have decided how people get back in after losing a device.

## Exercises

### Exercise 1: A `JwtDecoder` with missing claim checks

The AI gives you this with the note "secure: ES256 is pinned, signature and expiry are checked". The same auth server also issues tokens for `notification-api`.

```java
@Bean
JwtDecoder jwtDecoder() {
    return NimbusJwtDecoder
        .withJwkSetUri("https://auth.example.dev/.well-known/jwks.json")
        .jwsAlgorithm(SignatureAlgorithm.ES256)
        .build();
}
```

Find the bug, think of a test that proves it, then fix it.

::::deep[Solution to Exercise 1]
It checks neither `iss` nor `aud`. A token issued for `notification-api` has a valid signature and hasn't expired, so `booking-api` accepts it.

Test: sign a token with `aud = notification-api` using a test key from a fake JWKS and call `/api/flights`. It should return `401`; the code above returns `200`.

The shortest fix is to drop this bean and use the `issuer-uri` and `audiences` properties. If you want to keep the bean, add `decoder.setJwtValidator(new DelegatingOAuth2TokenValidator<>(JwtValidators.createDefaultWithIssuer(issuer), new JwtClaimValidator<List<String>>("aud", aud -> aud != null && aud.contains("booking-api"))))`. Keep the `aud != null`, because a token without that claim makes the lambda throw a `NullPointerException`.
::::

### Exercise 2: Single-use refresh tokens log users out

Your refresh tokens can be used only once, and using one again revokes everything. Since that was turned on, tickets saying "I was logged out for no reason" went from 5 to 300 a day, 80% of them from Android on 4G. The log shows `reuse detected` 1 to 3 seconds after the previous successful refresh, same device, same IP. Is this an attack or a design problem?

::::deep[Solution to Exercise 2]
A design problem. The app lost its connection just as the response was coming back: the server had marked `r1` as used and issued `r2`, but the app never received `r2`, so it sent `r1` again. The server took that for theft and revoked the whole chain. Two tabs of one SPA refreshing at the same moment end the same way.

In the first 15 minutes, use a feature flag to make reuse detection only write to the log. After that, add a grace period of a few dozen seconds in which sending `r1` again returns the same `r2`. On the client, allow only one refresh at a time.

Marking the token should be `UPDATE ... WHERE token_hash = ? AND used_at IS NULL` followed by a look at how many rows changed, so two parallel requests can't both get a new token.
::::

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
