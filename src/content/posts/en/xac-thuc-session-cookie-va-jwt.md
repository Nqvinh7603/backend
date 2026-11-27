---
title: "Authentication: Basic, API keys, session cookies and JWT"
description: "Basic auth, API keys, session cookies with the right security flags, where to keep tokens in a browser, JWT anatomy and pitfalls, refresh token rotation, token revocation, passkeys (WebAuthn) and Spring Security 7 on Spring Boot 4."
date: 2026-11-18
area: security
level: senior
kind: concept
series: backend-advanced
tags: [authentication, session-cookie, jwt, refresh-token, spring-security]
---

> **Backend security** series: [1. Encoding, hashing, encryption and signatures](/en/posts/ma-hoa-hash-va-chu-ky-so) · [2. Storing passwords and encrypting personal data](/en/posts/luu-mat-khau-va-ma-hoa-du-lieu-ca-nhan) · [3. Web attacks and the OWASP Top 10](/en/posts/tan-cong-web-va-owasp-top-10) · **4. Authentication: sessions, cookies and JWT** · [5. Authorization, SSO and OAuth2](/en/posts/phan-quyen-rbac-sso-va-oauth2)

:::summary
```mermaid
flowchart LR
  L["Login: password or passkey"] --> S["Session ID in an HttpOnly cookie"]
  L --> J["Short-lived access JWT + refresh token"]
  S --> R["Server looks up the store: instant revocation"]
  J --> V["Services verify the signature: revocation needs added state"]
```

- 401 = not authenticated (logging in again helps); 403 = we know who you are, but no permission.
- Session cookie: a random ID, revocable instantly; set `HttpOnly`, `Secure`, `SameSite`, `__Host-`.
- A JWT is **signed**, not encrypted; the server pins the algorithm and checks `iss`, `aud`, `exp`.
- Revoking a JWT before expiry needs added state: 5–15 minute access tokens + rotating refresh tokens.
- Tokens in localStorage die to one XSS bug. Web apps use a BFF; passkeys replace passwords and resist phishing.

**Read on if:** you're choosing between sessions and JWTs, about to review AI-written Spring Security config, or want to add passkey login.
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

## 1. The real problem

An SPA keeps a 30-day JWT in `localStorage`. A compromised npm package ships the tokens of 12,000 users to an attacker. Clicking "log out" does nothing: the tokens are valid for 29 more days and the server has no way to revoke them.

## 2. Why it happens

**Key idea:** every credential after login is a bearer credential: whoever holds it can use it. Two questions decide how safe it is: can JavaScript read it, and does the server keep state to revoke it.

Picture it: a session ID is a coat-check ticket, the coat stays at the counter; a JWT is a stamped name badge, anyone can read it and the guard only checks the stamp.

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

Go, Node.js and Django choose between the same kinds of credential.

| Kind | Server keeps | Revocation | Usually breaks at |
| --- | --- | --- | --- |
| Basic auth | Password hash | Change the password | Raw password on every request |
| API key | Key hash | Delete the key | Long-lived key, works once leaked |
| Session cookie | The whole session | Instant | Missing cookie flags, ID not changed on login |
| JWT | Only the signing key | Needs added state | No `aud` check, token picks the algorithm, stored in `localStorage` |
| Passkey | A public key | Delete the credential | The recovery path when a device is lost |

## 3. Mental model

**Key idea:** choose along two axes: who must verify the credential (one app or many services) and how fast revocation must be. Pick the simplest option that meets both.

| Option | Use when | Don't use when |
| --- | --- | --- |
| Session + Redis | A monolith, a few services trusting one store | Many teams, many services with no shared store |
| Short-lived access JWT + rotating refresh | Many services, mobile, an auth server exists | A single web app: more traps for no gain |
| API key (stored hashed) | Partners, machine-to-machine | End users |
| Basic auth over TLS | Internal tools | End users, the open internet |
| BFF + `HttpOnly` cookie | An SPA calling token-protected APIs | |
| Passkey (WebAuthn) | Replacing passwords for end users | Machine-to-machine |

Three shared rules:

- JavaScript never reads a long-lived credential.
- The server **pins** the algorithm and always checks `iss`, `aud`, `exp`.
- Know your revocation delay up front: the TTL, or instant thanks to state.

"What may they do?" is [part 5](/en/posts/phan-quyen-rbac-sso-va-oauth2); read [part 1](/en/posts/ma-hoa-hash-va-chu-ky-so) first (encoding, HMAC, digital signatures).

::::deep[Identity, 401, 403 and 404]
:::pitfall[Returning 403 for unauthenticated requests and 401 for missing permissions]{level=junior}
`401 Unauthorized` means **not authenticated** (with `WWW-Authenticate`; the client refreshes or logs in again); `403 Forbidden` means **no permission**, and logging in again is pointless.
:::

- **Identity**: what uniquely identifies a subject: a user id, an email, a client id. **Authentication**: proving identity with a password, an OTP, a certificate or a trusted token. **Authorization**: what X may do with which resource.
- At the airport, showing your ID at security is authentication; showing your boarding pass at the gate is authorization.
- Mixing the two codes up breaks clients.
- If a resource's mere existence is sensitive (someone else's order), returning 404 instead of 403 is acceptable.
::::

::::deep[Basic auth, API key design and OAuth2 client credentials]
Basic auth is for internal use over TLS only; API keys are for machine-to-machine calls, and the server stores only the hash.

| | Basic auth | API key |
| --- | --- | --- |
| Sends | `Authorization: Basic base64(username:password)` | A random string in `Authorization: Bearer ...` or `X-API-Key` |
| Limits | Raw password on **every** request, no logout | **Bearer secret**: whoever holds it can use it |
| Fits | Internal tools, service-to-service **over TLS** | Machine-to-machine |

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

- Basic auth: without the header the server replies 401 with `WWW-Authenticate: Basic realm="api"`, and the browser pops up a login dialog. Base64 is encoding, not encryption. The server runs a (deliberately slow) password hash on every request. Not for end users.
- An API key is like a house key with no name on it.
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

::::deep[Session cookies: flags, CSRF, session fixation, timeouts and scaling]
The server keeps the session data, the browser only holds a random ID in a cookie; deleting the session on the server logs the user out immediately.

| Attribute | Effect |
| --- | --- |
| `HttpOnly` | JavaScript can't read the cookie |
| `Secure` | Sent only over HTTPS |
| `SameSite=Lax` / `Strict` | Not sent when the request comes from another site (mitigates CSRF) |
| `__Host-` prefix | Requires `Secure`, `Path=/`, no `Domain`: subdomains can't overwrite it |

With `HttpOnly`, XSS **can't read** the session ID; `SameSite` blocks most CSRF and a CSRF token blocks the rest ([part 3](/en/posts/tan-cong-web-va-owasp-top-10)).

:::pitfall[Not changing the session ID after login invites session fixation]{level=mid}
The attacker plants an ID, the victim logs in on **that same ID**. Fix: issue a new ID on login (Spring Security does `changeSessionId()` by default), disable session IDs in URLs.
:::

You need both an **idle timeout** (15–30 minutes) and an **absolute timeout** (8–12 hours); a password change kills every session.

- After login the server creates a **session** (user id, creation time...) and sends the **session ID** in a cookie; the browser sends the cookie back automatically and the server looks the session up by ID.
- CSRF is a foreign page making your browser send a request with your real cookie; XSS is a foreign script running inside your page. The common claim that session cookies are "vulnerable to XSS and CSRF" is imprecise: `HttpOnly` and `SameSite` already block most of it.
- Also use the `__Host-` prefix. Ways to plant the ID: a link with `;jsessionid=`, or a subdomain writing a cookie onto the parent domain. The server attaches the user to the old ID, so the attacker is logged in too. Also change the ID on privilege change.
- The idle timeout counts inactivity; the absolute timeout applies even while active. With idle only, a stolen session kept "warm" lives forever.

**Are sessions hard to scale:** no, with Spring Session + Redis shared by every instance: under 1 ms extra per request.

:::tradeoff[Sessions in Redis or stateless JWT]{level=senior}
| | Session + Redis | JWT |
| --- | --- | --- |
| Revocation | Instant | Needs added state |
| Price | Every request depends on Redis | Bigger tokens, many configuration traps |
| Fits | A monolith, a few services | Many services, mobile, an auth server |
:::

- Session + Redis: "log out everywhere" is easy, a small cookie, no data handed to the client; only fits when services trust the same store.
- JWT: services verify the signature themselves with no outbound call, which suits many services owned by many teams, and mobile.
- Sessions are only hard to scale when they live in each instance's RAM. With many services: short-lived access JWTs plus stateful refresh tokens.
::::

::::deep[Where to keep credentials in the browser]
Anything JavaScript can read, XSS can read too.

| | Cookie | sessionStorage | localStorage |
| --- | --- | --- | --- |
| Sent automatically | Yes | No | No |
| Readable by JavaScript | No, if `HttpOnly` | Yes | Yes |
| Size | ~4 KB per cookie | ~5 MB | ~5–10 MB |
| Lives until | Server sets `Expires`/`Max-Age` | Tab closes | Explicitly cleared |

:::pitfall[Tokens in localStorage turn any XSS bug into account takeover]{level=senior}
Every script on your origin (an XSS bug, a compromised npm package) can read the token and ship it off until it expires; with an `HttpOnly` cookie, XSS can only send requests **while the page is open**.
:::

**BFF (Backend for Frontend)**: a thin backend holds the tokens server-side and the browser only gets a session cookie; this is the IETF's current recommendation.

- Many guides suggest storing the token in local storage; that is exactly the trap above.
- If tokens must live on the client, keep the access token in JavaScript memory and the refresh token in an `HttpOnly` cookie whose `Path` is limited to the refresh endpoint.
- The BFF sits in front of the SPA and is the recommendation for browser-based apps; it attaches the access token when calling the API. Native mobile apps keep tokens in the Keychain/Keystore.
::::

::::deep[JWT: anatomy, claims, choosing a signing algorithm and three common misconceptions]
The server checks the signature and expiry without a store lookup; the signature prevents tampering but hides nothing. Sent in `Authorization: Bearer ...`; three Base64url parts: `header.payload.signature`.

| Part | Holds |
| --- | --- |
| **Header** | `{"alg":"ES256","typ":"JWT","kid":"2026-11"}`: the algorithm and which key signed it |
| **Payload** | Claims: `iss`, `sub`, `aud`, `exp`, `nbf`, `iat`, `jti`... |
| **Signature** | A signature over `base64url(header) + "." + base64url(payload)` |

No cookie needed, so it works for mobile and web alike. The seven registered claims of RFC 7519: `iss` (issuer), `sub` (subject), `aud` (intended service), `exp` (expiry), `nbf` (not before), `iat` (issued at), `jti` (token ID); plus public claims (`email`, `scope`) and private ones (`tenant_id`).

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

::::deep[JWT pitfalls: alg none, algorithm confusion, skipping aud]
:::pitfall[Letting the token pick its algorithm leads to alg none and algorithm confusion]{level=senior}
A token with `"alg":"none"` and an empty signature, or RS256 switched to HS256 and signed with HMAC using the public key (algorithm confusion). Fix: the server **pins** the algorithm and key type, never reading them from the token.
:::

:::pitfall[Checking the signature but skipping aud, iss and exp]{level=senior}
A valid signature proves who issued the token, not that it's meant for **you**. Always check `iss`, `aud`, `exp`, `nbf`, with 30–60 seconds of clock skew.
:::

:::til[JWTs aren't encrypted: the payload is just Base64url]{level=junior}
Anyone holding the token can read it with `base64 -d`; the signature only prevents **tampering**.
:::

- **alg none**: old libraries accept the empty signature.
- **Algorithm confusion**: the service uses RS256 and its public key is, well, public. A library with a generic `verify(token, key)` uses the public key as the HMAC secret and accepts it. The algorithm and key type come from configuration.
- A token for a low-stakes service can be replayed against the payment service unless that service checks `aud`. Libraries usually check `exp` by default, **not** `aud`.
- Most JWTs are JWS (JSON Web Signature): the header and payload are only Base64url-encoded. Hiding requires JWE (JSON Web Encryption), five parts instead of three. Saying "JWTs are encrypted, so they're safe" is a red flag.
::::

::::deep[Refresh token rotation, reuse detection and four ways to revoke a JWT]
Access tokens live briefly and revocation moves to a stateful refresh token; to beat the TTL, add a denylist, a token version or a `sid`.

**Access tokens** live 5–15 minutes; **refresh tokens** live long, are stored hashed and **rotate**: each use invalidates the old one. An **already used** token showing up again revokes the whole **family** (every token from one login). Refresh tokens go only to the refresh endpoint. An already used token showing up again means two parties hold it; the server can't tell which is genuine, so it revokes the whole family.

:::pitfall[Rotating refresh tokens without a grace period logs real users out]{level=senior}
Losing connectivity as the refresh response arrives makes the client resend `r1`, and the whole family is revoked. Allow a grace period of a few dozen seconds that returns the same `r2`.
:::

| Approach | Mechanism | Revocation delay | Cost |
| --- | --- | --- | --- |
| Short TTL | Wait for expiry, revoke the refresh token | Up to the TTL | None |
| `jti` denylist | `jti` in Redis, TTL = remaining lifetime | Immediate | A Redis lookup per request |
| Token version | `ver` claim compared to `token_version` | Immediate, whole user | A version lookup (cacheable) |
| Session-bound | `sid` claim pointing at a server-side session | Immediate | Stateful again |

The last row is the common "embed session into token" suggestion; typically `sid` is checked only for sensitive operations. The "security levels of tokens" suggestion maps to the `acr`/`amr` claims (was MFA used?): sensitive APIs demand a higher level or force re-authentication.
::::

::::deep[Passkeys (WebAuthn): passwordless and phishing-resistant]
- A **passkey** is a WebAuthn (FIDO2) credential. At registration the device creates a key pair for that site (`rpId`, e.g. `example.com`); the server stores only the **public key**, the credential ID and the user.
- Login: the server sends a random challenge, the device unlocks with a fingerprint, face or PIN and signs the challenge with the private key; the server verifies the signature with the stored public key.
- **Phishing resistance**: the browser only signs for the registered origin, so a fake page on another domain can't get a signature. A leaked database holds nothing that logs anyone in, unlike password hashes.
- Synced passkeys (iCloud Keychain, Google Password Manager) follow the account across devices; hardware security keys stay bound to one device.
- A passkey only replaces the **login step**. The server still issues a session cookie or tokens afterwards, so the rest of this post still applies.
- The weak spot is recovery after losing a device: if recovery is an email link, the account is only as safe as the inbox.
- Registering a passkey needs a logged-in user, so keep another login method (password, email link) for the first time.
::::

## 4. In Spring Security 7 (Spring Boot 4)

**Key idea:** a JWT API is a resource server (a service that validates tokens itself): pin the algorithm, declare the `aud`; a session-based web app sets the cookie flags and adds Redis. Spring Security 7 accepts only the lambda DSL, `.and()` is gone.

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
```

```properties
spring.security.oauth2.resourceserver.jwt.issuer-uri=https://auth.example.dev
spring.security.oauth2.resourceserver.jwt.audiences=booking-api
spring.security.oauth2.resourceserver.jwt.jws-algorithms=ES256
```

Other stacks: Go uses `golang-jwt/jwt` with `jwt.WithValidMethods` and `go-webauthn`; Node.js uses `jose` (`jwtVerify` with `algorithms`, `audience`) and SimpleWebAuthn; .NET uses `AddJwtBearer` with `ValidAudience`. A tested lab for a stateless API that issues and validates JWTs is in [Spring Security for REST APIs](/en/posts/spring-security-rest-jwt-resource-server).

::::deep[Session config, a hand-written JwtDecoder and the SecurityContext trap]
:::til[Since Spring Security 6 the SecurityContext isn't saved to the session automatically]{level=senior}
A hand-written login must call `securityContextRepository.saveContext(context, request, response)`, or the next request is still unauthenticated. Common after moving to Spring Boot 3; Spring Security 7 (Spring Boot 4) keeps this behaviour.
:::

The Spring Security 7 configuration below has not been run inside a real application. A session-based web app (Spring Boot 4):

```properties
server.servlet.session.timeout=30m
server.servlet.session.cookie.name=__Host-SID
server.servlet.session.cookie.http-only=true
server.servlet.session.cookie.secure=true
server.servlet.session.cookie.same-site=lax
```

Adding the `spring-boot-starter-session-data-redis` starter (which brings in `spring-session-data-redis`) moves sessions into Redis; without `spring.session.timeout`, it falls back to `server.servlet.session.timeout`. Fixation protection (`changeSessionId`) is on by default.

When properties aren't enough, declare the `JwtDecoder` yourself. By default `NimbusJwtDecoder` trusts only RS256, so ES256 must be declared:

```java
@Bean
SecurityFilterChain api(HttpSecurity http) throws Exception {
    http.securityMatcher("/api/**")
        .csrf(c -> c.disable())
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

The SecurityContext trap: since Spring Security 6, `SecurityContextHolderFilter` replaces `SecurityContextPersistenceFilter` and **does not automatically save** the `SecurityContext` into the session at the end of the request. A common bug when upgrading from Spring Boot 2 to 3 or later. A login endpoint that only calls `SecurityContextHolder.getContext().setAuthentication(auth)` will see the next request as unauthenticated.

`NimbusJwtDecoder` fetches and caches the JWKS (5 minutes by default) and picks the key by `kid`, so keys rotate without redeploying services. Mapping claims to permissions and RBAC is in [part 5](/en/posts/phan-quyen-rbac-sso-va-oauth2).

Moving old code to Spring Security 7: replace every `.and()` with the lambda DSL and `apply(...)` with `with(...)`; `WebSecurityConfigurerAdapter` was already removed in 6.
::::

::::deep[Passkeys in Spring Security 7: `http.webAuthn(...)`]
Built in since Spring Security 6.4; in 7, add the `org.springframework.security:spring-security-webauthn` dependency (Spring Boot manages the version).

```java
@Bean
SecurityFilterChain web(HttpSecurity http) throws Exception {
    http
        .authorizeHttpRequests(a -> a.anyRequest().authenticated())
        .formLogin(Customizer.withDefaults())            // still need a way to log in to register a passkey
        .webAuthn(w -> w
            .rpId("example.com")
            .allowedOrigins("https://example.com"));
    return http.build();
}
```

- Default endpoints: the `/webauthn/register` page, `POST /webauthn/register/options` and `POST /webauthn/authenticate/options` (both need a CSRF token), `POST /webauthn/register`, `POST /login/webauthn`; the default login page offers passkey sign-in.
- Credentials are kept in memory by default and vanish on restart. In production declare `JdbcPublicKeyCredentialUserEntityRepository` and `JdbcUserCredentialRepository` beans.
- Spring Security 7 has built-in MFA: a passkey login grants the `FACTOR_WEBAUTHN` authority, a password grants `FACTOR_PASSWORD`; `@EnableMultiFactorAuthentication(authorities = ...)` requires all the listed factors for every rule.
::::

::::deep[Signing and verifying HS256 by hand with javax.crypto, and its test run]
Issuing is `b64(header) + "." + b64(payload)` followed by the HMAC-SHA256 of that string. Verifying: pin the algorithm, compare signatures in constant time, **read claims only after the signature checks out**, then check `iss`, `aud`, `exp` with clock skew. A minimal version with `javax.crypto`, to show there's nothing magic about JWT; in production use a library such as Nimbus JOSE + JWT. `javax.crypto` is a JDK package and was not renamed to `jakarta.*` like the Jakarta EE APIs. The Java code in this post was run on JDK 21.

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

The decisive points: `split("\\.", -1)` so an empty signature part isn't dropped; pin the algorithm; compare signatures with `MessageDigest.isEqual` **before** trusting any claim. A senior would add: parse JSON with a real library, check `nbf`, cap the token length.
::::

::::deep[The `rotate` function and its test run]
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
::::

## 5. Working with AI

**Key idea:** AI writes security config that runs right away and passes happy-path tests; what you must check yourself is what a token must **not** be able to do.

**Delegate to AI:** generating the `SecurityFilterChain`, MockMvc tests for 401/403/tampered tokens, curl scripts, migrating old `.and()` config to the lambda DSL, a sample passkey registration page.

**Check in AI-written code:**

- [ ] The algorithm is pinned on the server (`jwsAlgorithm` or `jws-algorithms`), never read from the token's `alg`.
- [ ] `aud` is checked (`audiences` or `JwtClaimValidator`), not just the signature and `exp`.
- [ ] `csrf.disable()` sits only on a chain that takes Bearer headers, never on a cookie chain.
- [ ] No token in `localStorage`; the session cookie has `HttpOnly`, `Secure`, `SameSite`.
- [ ] A hand-written login calls `saveContext`; login changes the session ID.
- [ ] Refresh tokens are stored hashed and rotate, with tests for reuse detection and the grace period.
- [ ] The API matches Spring Security 7: no `.and()`, no `WebSecurityConfigurerAdapter`; passkeys don't use in-memory repositories in production.

**Sample prompt:**

```text
Here are the SecurityFilterChain and JwtDecoder of booking-api (Spring Boot 4, Spring Security 7).
1. List every claim and header that is checked, and anywhere the token could decide the algorithm.
2. Write MockMvc tests that must return 401 for: a bad signature, alg none, aud = "notification-api", expired 2 minutes ago.
3. Point out which chains disable CSRF and whether each chain's credential is a cookie or a header.
4. Point out any API removed in Spring Security 7 that is still in the code.
Don't change the code until I agree with the list above.
```

## 6. Exercises for the AI era

**Key idea:** train judgement: review AI-written config, choose an authentication design, read an incident.

### Exercise 1: Review an AI-written `JwtDecoder`

AI generated the bean below for `booking-api`, described as "secure: ES256 pinned, signature and expiry checked". The same auth server also issues tokens for `notification-api`. Find the bug, name a test that proves it, fix it.

```java
@Bean
JwtDecoder jwtDecoder() {
    NimbusJwtDecoder decoder = NimbusJwtDecoder
        .withJwkSetUri("https://auth.example.dev/.well-known/jwks.json")
        .jwsAlgorithm(SignatureAlgorithm.ES256)
        .build();
    decoder.setJwtValidator(JwtValidators.createDefault());   // exp, nbf
    return decoder;
}
```

::::deep[Solution to Exercise 1]
- Bug: neither `iss` nor `aud` is checked. A token issued for `notification-api` has a valid signature and hasn't expired, so `booking-api` accepts it.
- Test: sign a token with `aud` = `notification-api` using the real key (or a test key in a fake JWKS), call `/api/flights`, expect `401`; the code above returns `200`.
- Fix: a `DelegatingOAuth2TokenValidator` with `JwtValidators.createDefaultWithIssuer(...)` and a `JwtClaimValidator` for `aud` as in section 4, or just the `issuer-uri` + `audiences` properties.
::::

### Exercise 2: Choose between two authentication designs

SPA, mobile, three services; access tokens live at most 15 minutes; "log out of all devices" takes effect within 1 minute; mobile doesn't ask for login again for 30 days. AI offers two options: **A** session + Redis shared by all three services; **B** 15-minute access JWTs + rotating refresh tokens + a token version. Pick one, justify it, and say what would change your choice.

::::deep[Solution to Exercise 2: case study, failure modes and access token TTL]
Pick **B**: 15-minute access JWTs + rotating refresh tokens + a token version give revocation within 30 seconds while services still verify tokens locally. Sessions only means all three services call the auth store; 30-day JWTs only can't be revoked. A password change must also take effect within 1 minute; the 30 days assume the app is used regularly. If one team owns all three services and they trust one Redis, A is simpler and still meets the requirements.

**Design**:

- The auth service issues 15-minute ES256 access tokens with `sub`, `aud`, `scope`, `ver`; services verify via JWKS.
- Refresh tokens rotate as in section 3, with a 30-day sliding expiry and a 90-day absolute one.
- Mobile keeps the refresh token in the Keychain/Keystore; the web goes through a BFF, and the browser only holds a `__Host-` `HttpOnly` cookie.
- "Log out everywhere": revoke all the user's families and bump `users.token_version`; services cache the version for 30 seconds and reject tokens with an older `ver`.

**Failure modes**: if the version store is down, fail open for read APIs and fail closed for money-moving APIs. Clock drift causes random `exp`/`nbf` failures, so keep NTP in sync.

:::tradeoff[How long access tokens should live]{level=senior}
- **5 minutes**: a leaked token is useful for only minutes, and revocation needs almost no state; but three times as many refreshes, more load on the auth server and more refresh races.
- **1 hour or more**: few refreshes; but a denylist or token version becomes practically mandatory, i.e. you're stateful again.
- 10–15 minutes is the common sweet spot; highly sensitive APIs add a `sid` check or step-up re-authentication instead of shortening the TTL for the whole system.
:::
::::

### Exercise 3: Read an incident

After enabling reuse detection for refresh tokens, "randomly logged out" tickets jump from 5 to 300 a day, 80% from Android on 4G. The log shows `reuse detected` 1–3 seconds after the previous successful refresh, same device, same IP. Attack or design flaw? What do you do in the next 15 minutes, and what is the root fix?

::::deep[Solution to Exercise 3: grace period and the refresh token table]
- **A design flaw**, not an attack: same device, same IP, 1–3 seconds apart. The app loses connectivity right as the response arrives; the server has marked `r1` used and issued `r2`, the client never got it and resends `r1`, and strict reuse detection revokes the whole family. Two SPA tabs refreshing at once do the same.
- Next 15 minutes: switch reuse detection to log-only (or widen the grace period) behind a feature flag, and keep the logs as evidence.
- Root fix: a grace period of a few dozen seconds that returns the same `r2`; besides the grace period, the client keeps only one refresh in flight at a time.
- Table `refresh_token(token_hash PK, family_id, user_id, used_at, revoked_at, expires_at)` with an index on `family_id`. Mark a token used with `UPDATE ... WHERE token_hash = $1 AND used_at IS NULL AND revoked_at IS NULL`: one affected row means valid; zero rows means look it up again to tell "doesn't exist" from "reused" (the SQL wasn't run against a real database).
::::

::::deep[References]
- [Spring Security: Passkeys](https://docs.spring.io/spring-security/reference/servlet/authentication/passkeys.html)
- [Spring Security: Multi-Factor Authentication](https://docs.spring.io/spring-security/reference/servlet/authentication/mfa.html)
- [Spring Security 6.4 GA (passkeys introduced)](https://spring.io/blog/2024/11/19/spring-security-6-4-goes-ga)
- [Preparing for 7.0: the lambda DSL is required](https://docs.spring.io/spring-security/reference/6.5/migration-7/configuration.html)
- [Spring Security: Session management, saving the SecurityContext](https://docs.spring.io/spring-security/reference/servlet/authentication/session-management.html)
- [Spring Security: OAuth2 Resource Server JWT](https://docs.spring.io/spring-security/reference/servlet/oauth2/resource-server/jwt.html)
- [Spring Boot 4: Spring Session](https://docs.spring.io/spring-boot/reference/web/spring-session.html)
::::

## Remember

- [ ] How 401 differs from 403 and how the client reacts.
- [ ] The four session cookie flags; change the session ID on login.
- [ ] Why tokens in localStorage are dangerous and how a BFF fixes it.
- [ ] The JWT verification steps and why algorithm confusion happens.
- [ ] Refresh token rotation, families, grace period.
- [ ] Sessions or JWTs; the four ways to revoke a JWT.
- [ ] Explain why passkeys resist phishing and enable them in Spring Security 7.
- [ ] Review AI-written security config with the checklist in section 5, and demand a 401 test for a wrong-`aud` token.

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
