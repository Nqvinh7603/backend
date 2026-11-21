---
title: "Authentication: Basic, API keys, session cookies and JWT"
description: "Basic auth, API keys, session cookies with the right security flags, where to keep tokens in a browser, JWT anatomy and pitfalls, refresh token rotation, token revocation and Spring Security 6."
date: 2026-11-18
area: security
level: senior
kind: concept
series: backend-advanced
tags: [authentication, session-cookie, jwt, refresh-token, spring-security]
---

> **Backend security** series: [1. Encoding, hashing, encryption and signatures](/en/posts/ma-hoa-hash-va-chu-ky-so) · [2. Storing passwords and encrypting personal data](/en/posts/luu-mat-khau-va-ma-hoa-du-lieu-ca-nhan) · [3. Web attacks and the OWASP Top 10](/en/posts/tan-cong-web-va-owasp-top-10) · **4. Authentication: sessions, cookies and JWT** · [5. Authorization, SSO and OAuth2](/en/posts/phan-quyen-rbac-sso-va-oauth2)

This post answers "who is calling the API?" with Basic auth, API keys, session cookies and JWT. Afterwards you can choose between sessions and JWTs, and know how to store, revoke and rotate tokens. "What may they do?" is [part 5](/en/posts/phan-quyen-rbac-sso-va-oauth2); read [part 1](/en/posts/ma-hoa-hash-va-chu-ky-so) first (encoding, HMAC, digital signatures).

:::summary
- 401 = not authenticated (logging in again helps); 403 = we know who you are, but no permission.
- Session cookie: a random ID pointing at server-side data, revocable instantly. Set `HttpOnly`, `Secure`, `SameSite`, `__Host-`; change the ID on login.
- A JWT is **signed**, not encrypted: anyone can read the payload. The server verifies the signature, pins the algorithm, and checks `iss`, `aud`, `exp`.
- A JWT can't be revoked before expiry without adding state: 5–15 minute access tokens + rotating refresh tokens with reuse detection.
- Trade-off: session + Redis is simple and revokes instantly; JWT suits many services and client types but has many traps.
- #1 trap: tokens in localStorage, where one XSS bug lets an attacker walk off with them. Web apps should use a BFF and an `HttpOnly` cookie.

**Picture it:** a session ID is a coat-check ticket, the coat stays at the counter; a JWT is a stamped name badge, anyone can read it and the guard only checks the stamp.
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
- Spring Security 6 no longer saves the SecurityContext to the session automatically.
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

## 1. Identity, authentication and authorization

**Key idea:** authentication proves "I am X"; authorization decides what X may do. Two jobs, two status codes.

- **Identity**: what uniquely identifies a subject: a user id, an email, a client id.
- **Authentication**: proving identity with a password, an OTP, a certificate or a trusted token.
- **Authorization**: what X may do with which resource.

At the airport, showing your ID at security is authentication; showing your boarding pass at the gate is authorization.

:::pitfall[Returning 403 for unauthenticated requests and 401 for missing permissions]{level=junior}
`401 Unauthorized` means **not authenticated** and must carry a `WWW-Authenticate` header; `403 Forbidden` means the server knows who you are but you **lack permission**. Mixing them up breaks clients: on 401 they refresh or log in again, on 403 that's pointless. If a resource's mere existence is sensitive (someone else's order), returning 404 instead of 403 is acceptable.
:::

## 2. Basic auth and API keys

**Key idea:** Basic auth sends the password on every request and only suits internal tools over TLS. An API key is a random secret for machine-to-machine calls; the server stores only its hash.

### 2.1. Basic auth

The client sends `Authorization: Basic base64(username:password)` on **every** request. Without the header the server replies 401 with `WWW-Authenticate: Basic realm="api"`, and the browser pops up a login dialog.

```mermaid
sequenceDiagram
    participant C as Client
    participant S as Server
    C->>S: GET /reports
    S-->>C: 401 + WWW-Authenticate Basic
    C->>S: GET /reports + Authorization Basic dXNlcjpwYXNz
    S->>S: Decode Base64, check password with bcrypt
    S-->>C: 200 + data
```

Base64 is encoding, not encryption. The real limits: the raw password travels on every request, the server runs a (deliberately slow) password hash on every request, and there's no logout. Fine for internal tools or service-to-service calls **over TLS**, not for end users.

### 2.2. API keys

An API key is a long random string sent in `Authorization: Bearer ...` or `X-API-Key`. It's a **bearer secret**: whoever holds it can use it, like a house key with no name on it.

::::deep[API key design and how it compares with OAuth2 client credentials]
- Generate with `SecureRandom`, at least 128 bits, with a readable prefix (`sk_live_`, `sk_test_`) so secret scanners can recognise it.
- **Store only a hash** (SHA-256 is enough because the key already has high entropy; no need for a slow password hash, see [part 2](/en/posts/luu-mat-khau-va-ma-hoa-du-lieu-ca-nhan)), plus the first few characters for lookup and display.
- Attach a scope, an owner and an expiry; let two keys be valid at once for a while so rotation has no downtime.
- If you need tamper or replay protection, a key isn't enough; sign the body with HMAC plus a timestamp, as payment gateways do ([part 1](/en/posts/ma-hoa-hash-va-chu-ky-so)).

:::tradeoff[API key or OAuth2 client credentials for machine-to-machine integration]{level=mid}
- **API key**: one header and you're done, no auth server needed; but keys are long-lived, a leaked key works until revoked, and every service looks keys up itself.
- **OAuth2 client credentials**: the client trades `client_id` + secret for a short-lived access token; services only verify the signature and the root secret rarely crosses the network. The price: running an auth server, and partners add a token-fetching step.
- Public API for many small partners: API keys. An auth server already exists and you need short-lived tokens and central auditing: client credentials.
:::
::::

## 3. Session cookies

**Key idea:** the server keeps the session data; the browser only holds a random ID in a cookie. Deleting the session on the server logs the user out immediately, the biggest advantage over JWT.

### 3.1. The flow and the cookie flags

After login the server creates a **session** (user id, creation time...) and sends the **session ID** in a cookie; the browser sends the cookie back automatically and the server looks the session up by ID.

```mermaid
sequenceDiagram
    participant B as Browser
    participant S as Server
    participant R as Session store
    B->>S: POST /login
    S->>R: Create session for user 42
    S-->>B: Set-Cookie SID=random, HttpOnly, Secure, SameSite=Lax
    B->>S: GET /orders + Cookie SID
    S->>R: Look up session by SID
    S-->>B: 200 + orders
```

| Attribute | Effect |
| --- | --- |
| `HttpOnly` | JavaScript can't read the cookie |
| `Secure` | Sent only over HTTPS |
| `SameSite=Lax` / `Strict` | Not sent when the request originates from another site (mitigates CSRF) |
| `__Host-` prefix | Browser accepts it only with `Secure`, `Path=/` and no `Domain`: subdomains can't overwrite it |

CSRF is a foreign page making your browser send a request with your real cookie; XSS is a foreign script running inside your page. The slides say session cookies are "vulnerable to XSS and CSRF". More precisely: with `HttpOnly`, XSS **can't read** the session ID; `SameSite` blocks most CSRF and a CSRF token blocks the rest ([part 3](/en/posts/tan-cong-web-va-owasp-top-10)).

:::pitfall[Not changing the session ID after login invites session fixation]{level=mid}
The attacker plants an unauthenticated session ID in the victim's browser (a link with `;jsessionid=`, or a subdomain writing a cookie onto the parent domain). The victim logs in, the server attaches the user to **that same ID**, and the attacker is now logged in too. Fix: issue a new ID on login or privilege change (Spring Security does `changeSessionId()` by default), disable session IDs in URLs, use the `__Host-` prefix.
:::

You need both an **idle timeout** (15–30 minutes of inactivity) and an **absolute timeout** (8–12 hours even while active); with idle only, a stolen session kept "warm" lives forever. A password change kills every session.

### 3.2. Are sessions really hard to scale?

The slides say sessions are "stateful, hence hard to scale". Only true when sessions live in each instance's RAM; Spring Session + Redis lets every instance share them, at one Redis read under 1 ms per request. Moving sessions into the database with Spring Session JDBC, limiting sessions and remember-me are covered in [the Spring Session and remember-me post](/en/posts/spring-session-va-remember-me).

:::tradeoff[Sessions in Redis or stateless JWT]{level=senior}
- **Session + Redis**: instant revocation, a small cookie, no data handed to the client, "log out everywhere" is easy. The price: every request depends on Redis, and it only fits when services trust the same store.
- **JWT**: services verify the signature themselves with no outbound call, which suits many services owned by many teams, and mobile. The price: no revocation before expiry without adding state, bigger tokens, many configuration traps.
- A monolith or a few services: session + Redis. Many services, many client types, a dedicated auth server: short-lived access JWTs plus stateful refresh tokens.
:::

## 4. Where to keep credentials in the browser

**Key idea:** anything JavaScript can read, XSS can read too. Web apps should keep tokens on the server (a BFF) and give the browser only an `HttpOnly` cookie.

| | Cookie | sessionStorage | localStorage |
| --- | --- | --- | --- |
| Size | ~4 KB per cookie | ~5 MB | ~5–10 MB |
| Lives until | Server sets `Expires`/`Max-Age` | Tab closes | Explicitly cleared |
| Sent automatically | Yes | No | No |
| Readable by JavaScript | No, if `HttpOnly` | Yes | Yes |

:::pitfall[Tokens in localStorage turn any XSS bug into account takeover]{level=senior}
The slides suggest storing the token in local storage, but every script on your origin (an XSS bug, a compromised npm package) can read it and ship the token off to be used from another machine until it expires. With an `HttpOnly` cookie, XSS can only send requests **while the page is open**. If tokens must live on the client, keep the access token in JavaScript memory and the refresh token in an `HttpOnly` cookie whose `Path` is limited to the refresh endpoint.
:::

A **BFF (Backend for Frontend)** is a thin backend in front of the SPA: it holds the tokens server-side, gives the browser a session cookie, and attaches the access token when calling the API. It's the IETF's current recommendation for browser-based apps; native mobile apps keep tokens in the Keychain/Keystore.

## 5. Token-based auth and JWT

**Key idea:** a JWT is a self-contained, signed token: the server checks the signature and expiry without a store lookup. The signature prevents tampering but hides nothing; the server pins the algorithm itself.

### 5.1. Anatomy

The client sends the token in `Authorization: Bearer ...`; no cookie needed, so it works for mobile and web alike. A JWT has three Base64url parts: `header.payload.signature`.

- **Header**: `{"alg":"ES256","typ":"JWT","kid":"2026-11"}`, the algorithm and which key signed it.
- **Payload**: the claims (fields of information). The seven registered claims of RFC 7519: `iss` (issuer), `sub` (subject), `aud` (intended service), `exp` (expiry), `nbf` (not before), `iat` (issued at), `jti` (token ID); plus public claims (`email`, `scope`) and private ones (`tenant_id`).
- **Signature**: a signature over `base64url(header) + "." + base64url(payload)`.

::::deep[Choosing a signing algorithm, three slide corrections and minor traps]
1. **JWTs are usually signed, not encrypted.** The common form is JWS: anyone can read the payload. The diagram where the "server decrypts the token" is wrong; the server **verifies the signature**. To hide the content use JWE, or simply keep sensitive data out of the token.
2. **"Recommended: AES" doesn't apply to JWT signatures.** AES is symmetric encryption. The signing algorithms are HS256 (HMAC-SHA256), RS256/PS256 (RSA), ES256 (ECDSA) and EdDSA.
3. The sample payload has `iat` = 1516239022 (2018) and `exp` = 1311281970 (2011): the token **expired before it was issued**, and a correct library rejects it.

:::tradeoff[HS256 or RS256/ES256 for JWTs]{level=senior}
- **HS256**: fast and simple, but every service that verifies tokens must hold **the same secret**, and anyone holding the secret can also **sign** tokens. Ten services with the secret are ten places that can leak the ability to forge an admin token.
- **RS256/ES256**: only the auth server holds the private key; services fetch the public key from a JWKS endpoint (a published JSON list of public keys) and can only verify. Rotate keys by publishing a new key under a new `kid` and keeping the old one until old tokens expire.
- Use HS256 when one service both issues and verifies; otherwise use asymmetric keys, preferably ES256 or EdDSA.
:::

Three minor traps:

- A weak HS256 secret can be brute-forced offline from one captured token; use 256 random bits.
- Stuffing in hundreds of permissions makes the token several KB and can exceed a proxy's header limit.
- `kid` should only select from a set of known keys.
::::

### 5.2. Signing and verifying HS256 by hand

Issuing is just `b64(header) + "." + b64(payload)` followed by the HMAC-SHA256 of that string. Verifying: pin the algorithm, compare signatures in constant time, **read claims only after the signature checks out**, then check `iss`, `aud`, `exp` with clock skew.

::::deep[HS256 JWT verifier with javax.crypto and its test run]
A minimal version with `javax.crypto`, to show there's nothing magic about JWT (in production use a library such as Nimbus JOSE + JWT). The Java code in this post was run on JDK 21.

```java
String verify(String token) {
    String[] parts = token.split("\\.", -1);
    if (parts.length != 3) throw new SecurityException("malformed");
    if (!decode(parts[0]).contains("\"alg\":\"HS256\"")) throw new SecurityException("unexpected alg");
    byte[] expected = hmacSha256(parts[0] + "." + parts[1]);
    if (!MessageDigest.isEqual(expected, B64URL_DEC.decode(parts[2])))   // constant-time comparison
        throw new SecurityException("bad signature");
    String payload = decode(parts[1]);                                   // read claims only AFTER the signature checks out
    if (!issuer.equals(claim(payload, "iss"))) throw new SecurityException("bad iss");
    if (!audience.equals(claim(payload, "aud"))) throw new SecurityException("bad aud");
    if (clock.instant().minus(SKEW).isAfter(Instant.ofEpochSecond(numClaim(payload, "exp"))))
        throw new SecurityException("expired");
    return claim(payload, "sub");
}
```

Running it with a 15-minute token: the valid token returns `user-42`; a changed `sub` with the old signature, `alg: none`, the wrong `aud`, and 16 minutes later are all rejected; 20 seconds past expiry (inside the 30-second skew) still passes.
::::

### 5.3. JWT pitfalls

:::pitfall[Letting the token pick its algorithm leads to alg none and algorithm confusion]{level=senior}
**alg none**: a token with `"alg":"none"` and an empty signature, which old libraries accept. **Algorithm confusion**: the service uses RS256 and its public key is, well, public; the attacker switches the header to HS256 and signs an HMAC with that public key. A library with a generic `verify(token, key)` uses the public key as the HMAC secret and accepts it. Fix: the server **pins** the algorithm and key type in configuration and never reads them from the token.
:::

:::pitfall[Checking the signature but skipping aud, iss and exp]{level=senior}
A valid signature proves the auth server issued the token, not that it was issued for **you**. A token for a low-stakes service can be replayed against the payment service unless that service checks `aud`. Always check `iss`, `aud`, `exp` and `nbf` with 30–60 seconds of clock skew. Libraries usually check `exp` by default, **not** `aud`.
:::

:::til[JWTs aren't encrypted: the payload is just Base64url]{level=junior}
Most JWTs are JWS (JSON Web Signature): the header and payload are only Base64url-encoded, so anyone holding the token can read them with `base64 -d`. The signature guarantees **nobody can change** the content undetected; it doesn't hide it. Hiding requires JWE (JSON Web Encryption), five parts instead of three. Saying "JWTs are encrypted, so they're safe" is a red flag.
:::

## 6. Refresh tokens and revocation

**Key idea:** access tokens live briefly, and revocation moves to a stateful refresh token on the server. Revoking faster than the TTL requires added state: a denylist, a token version or a `sid`.

### 6.1. Rotation and reuse detection

**Access tokens** live 5–15 minutes; **refresh tokens** live long, are stored hashed on the auth server, go only to the refresh endpoint, and **rotate**: each use invalidates the old one and returns a new one.

Every refresh token from one login belongs to a **family**. An **already used** token showing up again means two parties hold it; the server can't tell which is genuine, so it revokes the whole family.

::::deep[The rotate function, test run and grace period]
```java
synchronized String rotate(String presented) {
    Row row = byHash.get(sha256(presented));                 // store the hash only, never the raw token
    if (row == null || row.revoked()) throw new SecurityException("invalid refresh token");
    if (row.used()) {                                        // an old token is being reused: revoke the family
        revokeFamily(row.familyId());
        throw new SecurityException("reuse detected");
    }
    byHash.put(sha256(presented), row.markUsed());
    return mint(row.familyId(), row.userId());               // new refresh token, same family
}
```

Test run: rotating `r1` to `r2` works, replaying `r1` reports "reuse detected", and afterwards `r2` is rejected too. In production, replace `synchronized` with `UPDATE refresh_token SET used_at = now() WHERE token_hash = ? AND used_at IS NULL` and check the affected row count.

:::pitfall[Rotating refresh tokens without a grace period logs real users out]{level=senior}
A mobile app loses connectivity right as the refresh response arrives: the server has marked `r1` used and issued `r2`, the client never got it and resends `r1`, and strict reuse detection revokes the whole family. Two SPA tabs refreshing at once do the same. The usual fix: a grace period of a few dozen seconds during which reusing `r1` returns the same `r2` already issued, and on the client only one refresh in flight at a time.
:::
::::

### 6.2. Ways to revoke a JWT

| Approach | Mechanism | Revocation delay | Cost |
| --- | --- | --- | --- |
| Short TTL | Wait for expiry, revoke the refresh token | Up to the TTL | Nothing extra |
| `jti` denylist | Revoked `jti` in Redis, TTL = remaining lifetime | Immediate | A Redis lookup per request |
| Token version | `ver` claim compared to the user's `token_version` | Immediate for the whole user | A version lookup (cacheable) |
| Session-bound token | `sid` claim pointing at a server-side session | Immediate | Back to being stateful |

The last row is the slides' "embed session into token" suggestion; typically `sid` is checked only for sensitive operations. The "security levels of tokens" suggestion maps to the `acr`/`amr` claims (was MFA used?): sensitive APIs demand a higher level or force re-authentication.

## 7. Spring Security 6

**Key idea:** a session-based web app sets the cookie flags and adds Redis; a JWT API is a resource server (a service that validates tokens itself): pin the algorithm, check `aud`. The Spring Boot 3 upgrade trap: the SecurityContext is no longer saved to the session automatically.

Tested labs for both sides live in their own posts: a session web app with the filter chain and `UserDetailsService` in [form login with Spring Security](/en/posts/spring-security-form-login), and a stateless API that issues and validates JWTs in [Spring Security for REST APIs](/en/posts/spring-security-rest-jwt-resource-server).

::::deep[Session config, JWT resource server and the SecurityContext trap]
The Spring Security 6 configuration below has not been run inside a real application. A session-based web app (Spring Boot 3):

```properties
server.servlet.session.timeout=30m
server.servlet.session.cookie.name=__Host-SID
server.servlet.session.cookie.http-only=true
server.servlet.session.cookie.secure=true
server.servlet.session.cookie.same-site=lax
```

Adding `spring-session-data-redis` moves sessions into Redis. Fixation protection (`changeSessionId`) is on by default.

An API that accepts JWTs (a resource server):

```java
@Bean
SecurityFilterChain api(HttpSecurity http) throws Exception {
    http.securityMatcher("/api/**")
        .csrf(c -> c.disable())          // safe only because the credential is a Bearer header, not a cookie
        .sessionManagement(s -> s.sessionCreationPolicy(SessionCreationPolicy.STATELESS))
        .authorizeHttpRequests(a -> a
            .requestMatchers(HttpMethod.GET, "/api/flights/**").hasAuthority("SCOPE_flights:read")
            .anyRequest().authenticated())
        .oauth2ResourceServer(o -> o.jwt(Customizer.withDefaults()));  // scope -> SCOPE_xxx by default
    return http.build();
}

@Bean
JwtDecoder jwtDecoder() {
    NimbusJwtDecoder decoder = NimbusJwtDecoder
        .withJwkSetUri("https://auth.example.dev/.well-known/jwks.json")
        .jwsAlgorithm(SignatureAlgorithm.ES256)                              // pin the algorithm
        .build();
    decoder.setJwtValidator(new DelegatingOAuth2TokenValidator<>(
        JwtValidators.createDefaultWithIssuer("https://auth.example.dev"),   // iss + exp/nbf, 60s skew
        new JwtClaimValidator<List<String>>("aud", aud -> aud != null && aud.contains("booking-api"))));
    return decoder;
}
```

:::til[Spring Security 6 no longer saves the SecurityContext to the session automatically]{level=senior}
Since Spring Security 6, `SecurityContextHolderFilter` replaces `SecurityContextPersistenceFilter` and **does not automatically save** the `SecurityContext` into the session at the end of the request. A hand-written login endpoint that only calls `SecurityContextHolder.getContext().setAuthentication(auth)` will see the next request as unauthenticated. You must call `securityContextRepository.saveContext(context, request, response)`. A common bug when upgrading from Spring Boot 2 to 3.
:::
::::

`NimbusJwtDecoder` fetches and caches the JWKS, picks the key by `kid`, and refetches on an unknown `kid`, so keys rotate without redeploying services. Mapping claims to permissions and RBAC is in [part 5](/en/posts/phan-quyen-rbac-sso-va-oauth2).

## 8. Case study: web and mobile, 15-minute access, log out everywhere

**Key idea:** 15-minute access JWTs + rotating refresh tokens + a token version give revocation within 30 seconds while services still verify tokens locally.

**Problem**: a booking app with an SPA, a mobile app and three backend services. Access tokens live at most 15 minutes; "log out of all devices" or a password change must take effect within 1 minute; mobile shouldn't ask for login again for 30 days if used regularly.

**Why not a single mechanism**: sessions only means all three services call the auth store; 30-day JWTs only can't be revoked.

::::deep[Case study: detailed design, failure modes and access token TTL]
**Design**:

- The auth service issues 15-minute ES256 access tokens with `sub`, `aud`, `scope`, `ver`; services verify via JWKS.
- Refresh tokens rotate as in section 6.1, with a 30-day sliding expiry and a 90-day absolute one.
- Mobile keeps the refresh token in the Keychain/Keystore; the web goes through a BFF, and the browser only holds a `__Host-` `HttpOnly` cookie.
- "Log out everywhere": revoke all the user's families and bump `users.token_version`; services cache the version for 30 seconds and reject tokens with an older `ver`.

**Failure modes**: if the version store is down, fail open for read APIs and fail closed for money-moving APIs. Clock drift causes random `exp`/`nbf` failures, so keep NTP in sync.

:::tradeoff[How long access tokens should live]{level=senior}
- **5 minutes**: a leaked token is useful for only minutes, and revocation needs almost no state; but three times as many refreshes, more load on the auth server and more refresh races.
- **1 hour or more**: few refreshes; but a denylist or token version becomes practically mandatory, i.e. you're stateful again.
- 10–15 minutes is the common sweet spot; highly sensitive APIs add a `sid` check or step-up re-authentication instead of shortening the TTL for the whole system.
:::
::::

## Exercises

### Exercise 1: Write an HS256 JWT verifier

Task (paraphrased): sign and verify HS256 JWTs without a JWT library; reject a tampered payload, `alg: none`, the wrong `aud` and expired tokens; allow a little clock skew.

::::deep[Solution to Exercise 1]
The code is in section 5.2. The decisive points: `split("\\.", -1)` so an empty signature part isn't dropped; pin the algorithm; compare signatures with `MessageDigest.isEqual` **before** trusting any claim. A senior would add: parse JSON with a real library, check `nbf`, cap the token length.
::::

### Exercise 2: Refresh token rotation with reuse detection

Task (paraphrased): design the table and the `rotate` function: store hashes only, rotate on every use, revoke the whole chain on reuse.

::::deep[Solution to Exercise 2]
The function is in section 6.1. Table `refresh_token(token_hash PK, family_id, user_id, used_at, revoked_at, expires_at)` with an index on `family_id`. Mark a token used with `UPDATE ... WHERE token_hash = $1 AND used_at IS NULL AND revoked_at IS NULL`: one affected row means valid; zero rows means look it up again to tell "doesn't exist" from "reused" (the SQL wasn't run against a real database).
::::

## Remember

- Explain how 401 differs from 403 and how a client should react.
- Name the four session cookie flags and why the session ID must change on login.
- Explain why tokens in localStorage are dangerous and how a BFF fixes it.
- List the JWT verification steps (pinned algorithm, signature, `iss`/`aud`/`exp`) and why algorithm confusion happens.
- Know when to pick sessions or JWTs, and the four ways to revoke a JWT.

## Interview questions

### Junior

:::interview[How does authentication differ from authorization?]{level=junior}
**Authentication verifies who you are; authorization decides what you may do.**

Missing or bad credentials get 401 with `WWW-Authenticate`; authenticated but not permitted gets 403.
:::

:::interview[Is Basic auth secure?]{level=junior}
**Only acceptable over TLS for internal tools or service-to-service calls, because Base64 is just encoding.**

Over HTTPS nobody reads it on the wire, but the raw password travels with every request and there's no logout.
:::

:::interview[What are the parts of a JWT? Is the payload secret?]{level=junior}
**Three Base64url parts: header, payload, signature. The payload isn't secret; anyone holding the token can read it.**

The header has the algorithm and `kid`; the payload has claims like `iss`, `sub`, `aud`, `exp`; the signature only prevents tampering. Keep sensitive data out of the payload.
:::

### Mid

:::interview[Which flags should a session cookie have, and why?]{level=mid}
**`HttpOnly`, `Secure`, `SameSite=Lax`/`Strict` and the `__Host-` prefix.**

`HttpOnly` so scripts can't read it, `Secure` so it only travels over HTTPS, `SameSite` to mitigate CSRF, `__Host-` so subdomains can't overwrite it. Add idle and absolute timeouts, and change the session ID on login to block session fixation.
:::

:::interview[Are sessions really hard to scale?]{level=mid}
**No, only when sessions live in each instance's RAM.**

Spring Session + Redis lets every instance share them; the real cost is the dependency on Redis.
:::

:::interview[Where should an SPA keep its tokens?]{level=mid}
**Not in localStorage; best is a BFF that keeps tokens on the server while the browser only has an `HttpOnly` cookie.**

One XSS bug is enough to steal tokens from localStorage. Without a BFF, keep the access token in memory and the refresh token in an `HttpOnly` cookie scoped to the refresh endpoint.
:::

:::interview[How do refresh token rotation and reuse detection work?]{level=mid}
**Each refresh marks the old token used and issues a new one in the same family; if a used token shows up again, the whole family is revoked.**

A reused token means two parties hold it. You need a short grace period for clients that lost the response.
:::

### Senior

:::interview[How do you revoke a JWT before it expires?]{level=senior}
**You have to add state; typically a short TTL for most APIs and a state check for sensitive ones.**

The options: a short TTL plus refresh token revocation; a `jti` denylist in Redis; a per-user `token_version`; or a `sid` claim pointing at a server-side session.
:::

:::interview[What is JWT algorithm confusion and how do you prevent it?]{level=senior}
**The attacker switches `alg` from RS256 to HS256 and signs with the public key as the secret; prevent it by pinning the algorithm on the server.**

An RS256 public key is available to everyone, and a generic verify call accepts such a token. Pin the algorithm and key type on the server (e.g. `NimbusJwtDecoder.jwsAlgorithm(...)`), never read `alg` from the token, and reject `none`.
:::

:::interview[When do you choose sessions and when JWTs?]{level=senior}
**A monolith or a few services trusting one store: session + Redis. Many services, several client types, a dedicated auth server: short-lived JWTs.**

Session + Redis gives instant revocation and fewer traps. With JWTs: short-lived, asymmetrically signed access tokens verified via JWKS, plus stateful refresh tokens.
:::

:::interview[Design "log out of all devices" in a JWT-based system]{level=senior}
**Revoke all of the user's refresh token families and bump their `token_version`; services reject access tokens with an older `ver`.**

Services cache the version for a few dozen seconds. The revocation delay equals the cache time, not the TTL.
:::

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

---

Notes based on the Advanced Backend course (Ronin Engineer), rewritten in my own words.
