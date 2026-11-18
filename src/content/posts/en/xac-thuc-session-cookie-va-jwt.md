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

Every API request has to answer two questions: "who is calling?" and "are they allowed to do this?". This post covers the first one: Basic auth, API keys, session cookies and JWT, plus the traps senior interviews love to probe: where to keep tokens, how to revoke a JWT, how refresh token rotation works. The second question (RBAC, permissions, SSO, OAuth2) is [part 5](/en/posts/phan-quyen-rbac-sso-va-oauth2). Read [part 1](/en/posts/ma-hoa-hash-va-chu-ky-so) first if encoding vs HMAC vs digital signatures is still fuzzy.

The Java code here was run on JDK 21; the Spring Security 6 configuration has not been run inside a real application.

## 1. Identity, authentication and authorization

- **Identity**: the attributes that uniquely identify a subject: a user id, an email, a service's client id.
- **Authentication**: proving "I am X" with a password, an OTP, a certificate, or a token issued by a trusted party.
- **Authorization**: deciding what X may do with which resource.

At the airport, showing your ID at the security checkpoint is authentication; showing your boarding pass at the gate is authorization. A valid ID doesn't get you onto every flight.

:::pitfall[Returning 403 for unauthenticated requests and 401 for missing permissions]{level=junior}
`401 Unauthorized` actually means **not authenticated** (missing or bad credentials) and must carry a `WWW-Authenticate` header. `403 Forbidden` means the server knows who you are but you **lack permission**. Mixing them up breaks clients: on 401 they should refresh the token or log in again; on 403 logging in again is pointless. For resources whose mere existence is sensitive (someone else's order), returning 404 instead of 403 is acceptable.
:::

## 2. Basic auth and API keys

### 2.1. Basic auth

The client sends `Authorization: Basic base64(username:password)` on **every** request. Without the header the server replies 401 with `WWW-Authenticate: Basic realm="api"` and the browser pops up a login dialog.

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

Base64 is encoding, not encryption. The real limitations: the raw password travels on every request; the server runs a deliberately slow password hash on every request; there's no logout. Basic auth is still fine for internal tools or service-to-service calls **over TLS**; don't use it for end users.

### 2.2. API keys

For machine-to-machine integrations, an API key is a long random string sent in `Authorization: Bearer ...` or `X-API-Key`. It's a **bearer secret**: whoever holds it becomes its owner. A good design:

- Generate with `SecureRandom`, at least 128 bits, with a readable prefix (`sk_live_`, `sk_test_`) so secret scanners can recognise it.
- **Store only a hash** (SHA-256 is enough because the key already has high entropy; no need for a slow password hash, see [part 2](/en/posts/luu-mat-khau-va-ma-hoa-du-lieu-ca-nhan)), plus the first few characters for lookup and display.
- Attach a scope, an owner and an expiry; let two keys be valid at once for a while so rotation has no downtime.
- If you need tamper or replay protection, a key isn't enough; sign the body with HMAC plus a timestamp, as payment gateways do ([part 1](/en/posts/ma-hoa-hash-va-chu-ky-so)).

:::tradeoff[API key or OAuth2 client credentials for machine-to-machine integration]{level=mid}
- **API key**: one header and you're done, no auth server needed; but keys are long-lived, a leaked key works until revoked, and every service looks keys up itself.
- **OAuth2 client credentials**: the client trades `client_id` + secret for a short-lived access token; services only verify the token's signature and the root secret rarely crosses the network. The price: running an auth server, and partners write an extra token-fetching step.
- Public API for many small partners: API keys. An auth server already exists and you need short-lived tokens and central auditing: client credentials.
:::

## 3. Session cookies

### 3.1. The flow and the cookie flags

After login the server creates a **session** (user id, creation time...) on the server side and sends the **session ID** in a cookie. The browser sends the cookie automatically on later requests and the server looks the session up by ID.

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

The session ID is just a random pointer; deleting the session from the store logs the user out immediately, which is the biggest advantage over JWT.

| Attribute | Effect |
| --- | --- |
| `HttpOnly` | JavaScript can't read the cookie |
| `Secure` | Sent only over HTTPS |
| `SameSite=Lax` / `Strict` | Not sent when the request originates from another site (mitigates CSRF) |
| `__Host-` prefix | Browser accepts it only with `Secure`, `Path=/` and no `Domain`: subdomains can't overwrite it |

The slides say session cookies are "vulnerable to XSS and CSRF". More precisely: with `HttpOnly`, XSS **can't read** the session ID; for CSRF, `SameSite` blocks most cases and a CSRF token blocks the rest ([part 3](/en/posts/tan-cong-web-va-owasp-top-10)).

:::pitfall[Not changing the session ID after login invites session fixation]{level=mid}
The attacker obtains a valid, unauthenticated session ID and plants it in the victim's browser (a link with `;jsessionid=`, or a subdomain writing a cookie onto the parent domain). The victim logs in, the server attaches the user to **that same ID**, and the attacker holding it is now logged in too. Fix: issue a new session ID on login or on privilege change (Spring Security does `changeSessionId()` by default), disable session IDs in URLs, use the `__Host-` prefix.
:::

You need both an **idle timeout** (15–30 minutes of inactivity) and an **absolute timeout** (8–12 hours even while active); with idle only, a stolen session the attacker keeps "warm" lives forever. Changing the password should kill every session.

### 3.2. Are sessions really hard to scale?

The slides say sessions are "stateful, hence hard to scale". That's only true when sessions live in each instance's RAM; Spring Session with Redis lets every instance share them, at the cost of one Redis read per request, well under 1 ms.

:::tradeoff[Sessions in Redis or stateless JWT]{level=senior}
- **Session + Redis**: instant revocation, a small cookie, no data handed to the client, "log out everywhere" is easy. The price: every request depends on Redis, and it only fits when services trust the same store.
- **JWT**: services verify the signature themselves with no outbound call, which suits many services owned by many teams, and mobile clients. The price: no revocation before expiry without adding state, bigger tokens, many configuration traps.
- A monolith or a few services: session + Redis is simpler and safer. Many services, many client types, a dedicated auth server: short-lived access JWTs plus stateful refresh tokens.
:::

## 4. Where to keep credentials in the browser

| | Cookie | sessionStorage | localStorage |
| --- | --- | --- | --- |
| Size | ~4 KB per cookie | ~5 MB | ~5–10 MB |
| Lives until | Server sets `Expires`/`Max-Age` | Tab closes | Explicitly cleared |
| Sent automatically | Yes | No | No |
| Readable by JavaScript | No, if `HttpOnly` | Yes | Yes |

:::pitfall[Tokens in localStorage turn any XSS bug into account takeover]{level=senior}
The slides suggest storing the token in local storage, but every script running on your origin (a small XSS bug, a compromised npm package) can read localStorage and ship the token elsewhere, and the attacker then uses it from their own machine until it expires. With an `HttpOnly` cookie, XSS can only send requests **while the page is open**; it can't carry the credential away. Web apps should keep tokens on the server (the BFF pattern) and give the browser only an `HttpOnly; Secure; SameSite` cookie; if tokens must live on the client, keep the access token in JavaScript memory and the refresh token in an `HttpOnly` cookie whose `Path` is limited to the refresh endpoint.
:::

A **BFF (Backend for Frontend)** is a thin backend in front of the SPA: it holds the tokens server-side, gives the browser an ordinary session cookie, and attaches the access token when forwarding calls to the API. It's the IETF's current recommendation for browser-based apps. Native mobile apps keep tokens in the Keychain/Keystore.

## 5. Token-based auth and JWT

### 5.1. Anatomy

The server issues a **self-contained, signed token**; the client sends it back in `Authorization: Bearer ...`; the server checks the signature and expiry without a store lookup. Not relying on cookies makes it convenient for both mobile and web.

A JWT has three Base64url parts: `header.payload.signature`.

- **Header**: `{"alg":"ES256","typ":"JWT","kid":"2026-11"}`, the algorithm and which key signed it.
- **Payload**: the seven registered claims of RFC 7519 are `iss` (issuer), `sub` (subject), `aud` (intended service), `exp` (expiry), `nbf` (not before), `iat` (issued at), `jti` (token ID); plus public claims (`email`, `scope`) and private ones (`tenant_id`).
- **Signature**: a signature over `base64url(header) + "." + base64url(payload)`.

Three things in the slides need correcting:

1. **JWTs are usually signed, not encrypted.** The common form is JWS: anyone can read the payload. The diagram where the "server decrypts the token" is wrong; the server **verifies the signature**. To hide the content use JWE, or simply keep sensitive data out of the token.
2. **"Recommended: AES" doesn't apply to JWT signatures.** AES is symmetric encryption. The signing algorithms are HS256 (HMAC-SHA256), RS256/PS256 (RSA), ES256 (ECDSA) and EdDSA.
3. The sample payload has `iat` = 1516239022 (2018) and `exp` = 1311281970 (2011): the token **expired before it was issued**, and a correct library rejects it.

:::tradeoff[HS256 or RS256/ES256 for JWTs]{level=senior}
- **HS256**: fast and simple, but every service that verifies tokens must hold **the same secret**, and anyone holding the secret can also **sign** tokens. Ten services with the secret are ten places that can leak the ability to forge an admin token.
- **RS256/ES256**: only the auth server holds the private key; services fetch the public key from a JWKS endpoint and can only verify. Rotate keys by publishing a new key under a new `kid` and keeping the old one until old tokens expire.
- Use HS256 when one service both issues and verifies; otherwise use asymmetric keys, preferably ES256 or EdDSA.
:::

### 5.2. Signing and verifying HS256 by hand

A minimal version with `javax.crypto`, to show there's nothing magic about JWT (in production use a library such as Nimbus JOSE + JWT). Issuing is just `b64(header) + "." + b64(payload)` followed by the HMAC-SHA256 of that string; the interesting part is verification:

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

### 5.3. JWT pitfalls

:::pitfall[Letting the token pick its algorithm leads to alg none and algorithm confusion]{level=senior}
**alg none**: the attacker sends a token with `"alg":"none"` and an empty signature, and old libraries accept it. **Algorithm confusion**: the service uses RS256 and its public key is, well, public; the attacker switches the header to HS256 and signs an HMAC using the public key as the secret; a library with a generic `verify(token, key)` uses the public key as the HMAC secret and accepts it. Fix: the server **pins** the algorithm and key type in configuration and never reads them from the token.
:::

:::pitfall[Checking the signature but skipping aud, iss and exp]{level=senior}
A valid signature only proves the auth server issued the token, not that it was issued for **you**. If one auth server issues tokens for many services, a token for a low-stakes service can be replayed against the payment service unless that service checks `aud`. Always check `iss`, `aud`, `exp` and `nbf` with 30–60 seconds of clock skew. Libraries usually check `exp` by default but **not** `aud`.
:::

Also: a weak HS256 secret can be brute-forced offline from a single captured token (use 256 random bits); stuffing hundreds of permissions in makes the token several KB and can exceed a proxy's header limit; `kid` should only select from a set of known keys.

:::til[JWTs aren't encrypted: the payload is just Base64url]{level=junior}
Most JWTs are JWS (JSON Web Signature): the header and payload are only Base64url-encoded, so anyone holding the token can read them with one `base64 -d`. The signature guarantees **nobody can change** the content undetected; it doesn't hide it. Hiding requires JWE (JSON Web Encryption), which has five parts instead of three. Saying "JWTs are encrypted, so they're safe" in an interview is a red flag.
:::

## 6. Refresh tokens and revocation

### 6.1. Rotation and reuse detection

A JWT can't be revoked before it expires, so keep the **access token short-lived** (5–15 minutes) and issue a long-lived **refresh token** alongside it. The refresh token is a **stateful** random string (stored hashed on the auth server), sent only to the refresh endpoint, and **rotated**: each use invalidates the old one and returns a new one.

Every refresh token descended from one login belongs to a **family**. If an **already used** token shows up again, two parties must be holding it; the server can't tell which one is genuine, so it revokes the whole family.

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

### 6.2. Ways to revoke a JWT

| Approach | Mechanism | Revocation delay | Cost |
| --- | --- | --- | --- |
| Short TTL | Wait for expiry, revoke the refresh token | Up to the TTL | Nothing extra |
| `jti` denylist | Revoked `jti` in Redis, TTL = remaining lifetime | Immediate | A Redis lookup per request |
| Token version | `ver` claim compared to the user's `token_version` | Immediate for the whole user | A version lookup (cacheable) |
| Session-bound token | `sid` claim pointing at a server-side session | Immediate | Back to being stateful |

The last row is the slides' "embed session into token" suggestion; typically `sid` is checked only for sensitive operations, while reads accept a delay up to the TTL. The "security levels of tokens" suggestion maps to the `acr`/`amr` claims (was MFA used?): sensitive APIs demand a higher level or force re-authentication.

## 7. Spring Security 6

A session-based web app (Spring Boot 3):

```properties
server.servlet.session.timeout=30m
server.servlet.session.cookie.name=__Host-SID
server.servlet.session.cookie.http-only=true
server.servlet.session.cookie.secure=true
server.servlet.session.cookie.same-site=lax
```

Adding `spring-session-data-redis` moves sessions into Redis. Fixation protection (`changeSessionId`) is on by default.

:::til[Spring Security 6 no longer saves the SecurityContext to the session automatically]{level=senior}
Since Spring Security 6, `SecurityContextHolderFilter` replaces `SecurityContextPersistenceFilter` and **does not automatically save** the `SecurityContext` into the session at the end of the request. A hand-written login endpoint that only calls `SecurityContextHolder.getContext().setAuthentication(auth)` will see the next request as unauthenticated. You must call `securityContextRepository.saveContext(context, request, response)`. It's a common bug when upgrading from Spring Boot 2 to 3.
:::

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

`NimbusJwtDecoder` fetches and caches the JWKS, picks the key by `kid`, and refetches on an unknown `kid`, so the auth server can rotate keys without redeploying services. Mapping claims to fine-grained permissions and RBAC is in [part 5](/en/posts/phan-quyen-rbac-sso-va-oauth2).

## 8. Case study: web and mobile, 15-minute access, log out everywhere

**Problem**: a booking app with an SPA and a mobile app, three backend services. Access tokens live at most 15 minutes; "log out of all devices" or a password change must take effect within 1 minute; the mobile app shouldn't ask for login again for 30 days if used regularly.

**Options**: sessions only means all three services call the auth store; 30-day JWTs only can't be revoked. Pick **15-minute access JWTs + rotating refresh tokens + a token version**.

**Design**:

- The auth service issues 15-minute ES256 access tokens with `sub`, `aud`, `scope`, `ver`; services verify via JWKS.
- Refresh tokens rotate as in section 6.1, with a 30-day sliding expiry and a 90-day absolute one.
- Mobile keeps the refresh token in the Keychain/Keystore; the web goes through a BFF, and the browser only holds a `__Host-` `HttpOnly` cookie.
- "Log out everywhere": revoke all the user's families and bump `users.token_version`; services cache the version for 30 seconds and reject tokens with an older `ver`. Revocation delay ≤ 30 seconds.

**Failure modes**: if the version store is down, fail open for read APIs and fail closed for money-moving APIs; clock drift causes random `exp`/`nbf` failures, so keep NTP in sync.

:::tradeoff[How long access tokens should live]{level=senior}
- **5 minutes**: a leaked token is useful for only minutes, and revocation needs almost no state; but three times as many refreshes, more load on the auth server and more refresh races.
- **1 hour or more**: few refreshes; but a denylist or token version becomes practically mandatory, i.e. you're stateful again.
- 10–15 minutes is the common sweet spot; highly sensitive APIs add a `sid` check or step-up re-authentication instead of shortening the TTL for the whole system.
:::

## Exercises

### Exercise 1: Write an HS256 JWT verifier

Task (paraphrased): sign and verify HS256 JWTs without a JWT library; reject a tampered payload, `alg: none`, the wrong `aud` and expired tokens; allow a little clock skew.

Solution: section 5.2. The decisive points: `split("\\.", -1)` so an empty signature part isn't dropped; pin the algorithm; compare signatures with `MessageDigest.isEqual` **before** trusting any claim. A senior would add: parse JSON with a real library, check `nbf`, cap the token length.

### Exercise 2: Refresh token rotation with reuse detection

Task (paraphrased): design the table and the `rotate` function: store hashes only, rotate on every use, revoke the whole chain on reuse.

Solution: the function is in section 6.1. Table `refresh_token(token_hash PK, family_id, user_id, used_at, revoked_at, expires_at)` with an index on `family_id`. Mark a token used with `UPDATE ... WHERE token_hash = $1 AND used_at IS NULL AND revoked_at IS NULL`: one affected row means valid; zero rows means look it up again to tell "doesn't exist" from "reused" (the SQL wasn't run against a real database).

## Interview questions

### Junior

:::interview[How does authentication differ from authorization?]{level=junior}
Authentication verifies who you are; authorization decides what you may do. Missing or bad credentials get 401 with `WWW-Authenticate`; authenticated but not permitted gets 403.
:::

:::interview[Is Basic auth secure?]{level=junior}
Base64 is just encoding. Over HTTPS nobody reads it on the wire, but the raw password travels with every request and there's no logout. It's fine for internal tools or service-to-service calls over TLS.
:::

:::interview[What are the parts of a JWT? Is the payload secret?]{level=junior}
Header (algorithm, `kid`), payload (claims like `iss`, `sub`, `aud`, `exp`), signature, all Base64url. Anyone holding the token can read the payload; the signature only prevents tampering. Keep sensitive data out of it.
:::

### Mid

:::interview[Which flags should a session cookie have, and why?]{level=mid}
`HttpOnly` so scripts can't read it, `Secure` so it only travels over HTTPS, `SameSite=Lax`/`Strict` to mitigate CSRF, the `__Host-` prefix so subdomains can't overwrite it. Add idle and absolute timeouts, and change the session ID on login to block session fixation.
:::

:::interview[Are sessions really hard to scale?]{level=mid}
Only when sessions live in each instance's RAM. Spring Session + Redis lets every instance share them; the real cost is the dependency on Redis.
:::

:::interview[Where should an SPA keep its tokens?]{level=mid}
Not in localStorage, because one XSS bug is enough to steal them. Best is a BFF: tokens stay on the server, the browser only has an `HttpOnly` cookie. Without a BFF, keep the access token in memory and the refresh token in an `HttpOnly` cookie scoped to the refresh endpoint.
:::

:::interview[How do refresh token rotation and reuse detection work?]{level=mid}
Each refresh marks the old token used and issues a new one in the same family. A used token showing up again means two parties hold it, so the whole family is revoked. You need a short grace period for clients that lost the response.
:::

### Senior

:::interview[How do you revoke a JWT before it expires?]{level=senior}
You add state: a short TTL plus refresh token revocation; a `jti` denylist in Redis; a per-user `token_version`; or a `sid` claim pointing at a server-side session. Typically a short TTL for most APIs and a state check for sensitive ones.
:::

:::interview[What is JWT algorithm confusion and how do you prevent it?]{level=senior}
The service uses RS256 with a public key everyone can get; the attacker switches the header to HS256 and signs an HMAC with the public key as the secret; a generic verify call accepts it. Prevent it by pinning the algorithm and key type on the server (e.g. `NimbusJwtDecoder.jwsAlgorithm(...)`), never reading `alg` from the token, and rejecting `none`.
:::

:::interview[When do you choose sessions and when JWTs?]{level=senior}
A monolith or a few services that trust one store: session + Redis, instant revocation, fewer traps. Many services owned by many teams, several client types, a dedicated auth server: short-lived asymmetrically signed access JWTs verified via JWKS, plus stateful refresh tokens.
:::

:::interview[Design "log out of all devices" in a JWT-based system]{level=senior}
Revoke all of the user's refresh token families and bump their `token_version`; access tokens carry a `ver` claim, services cache the version for a few dozen seconds and reject older tokens. The revocation delay equals the cache time, not the TTL.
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
