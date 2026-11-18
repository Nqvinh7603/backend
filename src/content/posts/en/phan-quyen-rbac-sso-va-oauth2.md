---
title: "Authorization, SSO and OAuth2: from RBAC to OpenID Connect"
description: "Two authorization case studies (RBAC and roles + permissions) with schemas and Spring Security, object-level checks, ABAC/ReBAC, an SSO case study built on parent-domain cookies and the standard alternative with an IdP + OpenID Connect, how OAuth2 differs from OIDC, and a JDK 21 solution to the JWT + permissions homework."
date: 2026-11-18
area: security
level: senior
kind: practice
series: backend-advanced
tags: [rbac, permission-based-access, sso, oauth2, openid-connect]
---

> **Backend security** series: [1. Encoding, hashing, encryption and signatures](/en/posts/ma-hoa-hash-va-chu-ky-so) · [2. Storing passwords and encrypting personal data](/en/posts/luu-mat-khau-va-ma-hoa-du-lieu-ca-nhan) · [3. Web attacks and the OWASP Top 10](/en/posts/tan-cong-web-va-owasp-top-10) · [4. Authentication: sessions, cookies and JWT](/en/posts/xac-thuc-session-cookie-va-jwt) · **5. Authorization, SSO and OAuth2**

Authentication answers "who are you"; authorization answers "what may you do, and to which data". Serious real-world vulnerabilities tend to live in authorization: the OWASP Top 10 (2021) puts **Broken Access Control** at number one. This post walks through the course's three case studies (plain RBAC, roles + permissions, and SSO for two web apps under one parent domain), covers what the slides only list as "further reading" (OAuth 2.0, OpenID Connect, SAML), and ends with a tested JDK 21 solution to the homework. JWT structure and its pitfalls are in [part 4](/en/posts/xac-thuc-session-cookie-va-jwt).

## 1. Case study: plain RBAC

A flight management system has admins, operations staff and customers. The first idea everyone has is **Role-Based Access Control**: users get roles, and the code says which roles may call which API.

```sql
CREATE TABLE app_user (user_id BIGINT PRIMARY KEY, username VARCHAR(64) NOT NULL UNIQUE);
CREATE TABLE role     (role_id BIGINT PRIMARY KEY, role_name VARCHAR(64) NOT NULL UNIQUE);
CREATE TABLE role_binding (
    user_id BIGINT NOT NULL REFERENCES app_user(user_id),
    role_id BIGINT NOT NULL REFERENCES role(role_id),
    PRIMARY KEY (user_id, role_id)
);
```

The token carries a `"roles": ["ADMIN"]` claim and the code declares roles per endpoint (Spring Security 6 needs `@EnableMethodSecurity`):

```java
@PreAuthorize("hasAnyRole('ADMIN', 'OPERATOR')")
@PostMapping("/flights")
FlightDto create(@RequestBody @Valid CreateFlight cmd) { ... }
```

The slides list three limitations, all caused by **checking roles in code**: overlapping roles (OPERATOR and SUPPORT differ by a single cancel-ticket right), role explosion (`OPERATOR_HN`, `OPERATOR_READONLY`… until you have hundreds of roles nobody dares delete), and changing access means editing `@PreAuthorize` and redeploying.

:::pitfall[`hasRole('ADMIN')` checks the authority `ROLE_ADMIN`, not `ADMIN`]{level=mid}
In Spring Security, `hasRole('ADMIN')` adds a prefix and looks for the authority `ROLE_ADMIN`; `hasAuthority('ADMIN')` matches the exact string. If your converter maps the JWT `roles` claim to `ADMIN` without the prefix, every `hasRole` returns 403 even though the token is fine. The resource server maps each scope to `SCOPE_<scope>` by default, so scope checks must read `hasAuthority('SCOPE_flights:create')`. Pick one convention, configure `JwtGrantedAuthoritiesConverter` to match, and test both the allowed and the denied case.
:::

## 2. Case study: roles + permissions

Add one level of indirection: **permission = resource + action** (`flights:create`, `airports:list`), **role = a set of permissions**. Code checks permissions only; roles become data that an admin can change at runtime.

```sql
CREATE TABLE permission (permission_id BIGINT PRIMARY KEY, permission_name VARCHAR(128) NOT NULL UNIQUE);
CREATE TABLE permission_binding (
    role_id       BIGINT NOT NULL REFERENCES role(role_id),
    permission_id BIGINT NOT NULL REFERENCES permission(permission_id),
    PRIMARY KEY (role_id, permission_id)
);
-- A user's effective permissions
SELECT DISTINCT p.permission_name
FROM role_binding rb
JOIN permission_binding pb ON pb.role_id = rb.role_id
JOIN permission p          ON p.permission_id = pb.permission_id
WHERE rb.user_id = :userId;
```

The code says `@PreAuthorize("hasAuthority('flights:create')")` and never changes again; letting SUPPORT cancel tickets is one `INSERT INTO permission_binding`. The slides name two remaining limitations: the finer you slice resources, the harder the permission list is to manage, and **field-level** control (you may see a flight but not its cost price) has no direct expression in this model.

The course's JWT example puts the permission list into the `scope` claim. That choice has a price:

:::tradeoff[Permissions inside the JWT, or looked up per request]{level=senior}
- **Permissions in the token**: no DB call, every service can read them. The cost: tokens grow (past 8 KB of headers you hit the default limit of many proxies and Tomcat), and permissions are **stale until the token expires**.
- **Token carries identity only**, services look permissions up in the DB or a short-TTL cache (evicted when bindings change): small tokens, near-instant revocation, one extra lookup on the hot path.
- Usually combined: 5–15 minute access tokens with coarse permissions, sensitive actions (moving money, deleting data) re-checked at call time, and emergency revocation through a deny list keyed by `sub` or `jti`.
:::

:::pitfall[Changing permissions in the DB doesn't change tokens already issued]{level=mid}
When permissions live in the JWT, removing a user's role in the DB does nothing to the token they hold: it stays valid with the old permissions until `exp`. The classic story: someone leaves the company and can still call admin APIs for hours because access tokens live for 24 hours. Keep access tokens short, re-check current permissions when exchanging a refresh token, and check sensitive operations against the source of truth.
:::

## 3. Beyond roles and permissions

**Object-level authorization.** `bookings:read` says the user may read bookings, not **which** bookings. A `GET /bookings/{id}` that only checks the permission is an IDOR: change the id in the URL and you read someone else's booking.

```java
@GetMapping("/bookings/{id}")
@PreAuthorize("hasAuthority('bookings:read')")
BookingDto get(@PathVariable long id, @AuthenticationPrincipal Jwt jwt) {
    return bookings.findByIdAndOwnerId(id, Long.parseLong(jwt.getSubject()))  // ownership lives in the query
            .map(BookingDto::from)
            .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND));
}
```

:::pitfall[Checking a permission without checking ownership is an IDOR]{level=senior}
`hasAuthority('bookings:read')` answers "may this user read bookings", not "may they read booking 42". Every endpoint that takes an id from the client must also check the relationship between the user and the object (owner, same tenant). The safest place is the query itself (`WHERE id = ? AND owner_id = ?`, or Hibernate 6's `@TenantId`), returning 404 so you don't reveal that the object exists. A mandatory test: user A requests user B's id and expects 404.
:::

**Multi-tenancy.** In SaaS every permission is scoped to a tenant: `role_binding` gets a `tenant_id`, the token carries the active tenant, every query filters by it, and PostgreSQL Row-Level Security makes a good second line of defence.

**ABAC and ReBAC.** When rules depend on **attributes** ("the Hanoi branch may only edit flights departing HAN, during working hours"), use ABAC, usually with a policy engine such as Open Policy Agent or AWS Cedar. When access flows through **relationships** (sharing a parent folder grants access to the files inside), use ReBAC on the Google Zanzibar model, with OpenFGA or SpiceDB as open-source options. **Field-level** access usually belongs in the response layer: permission-specific DTOs or masked fields. Never rely on the frontend hiding a column.

:::tradeoff[RBAC, roles + permissions, ABAC or ReBAC]{level=senior}
- **Plain RBAC**: simple, enough for internal systems with few roles; changes need a deploy and roles tend to explode.
- **Roles + permissions**: stable code, runtime changes; the default for most backends, but it can't express ownership or context by itself.
- **ABAC (OPA, Cedar)**: expresses attribute-based rules; policies are hard to read, hard to test, and make "who can do what" hard to answer.
- **ReBAC (OpenFGA, SpiceDB)**: fits sharing and hierarchies; you must sync relationships into the authorization system and accept extra latency.
In practice: roles + permissions for functional access plus ownership/tenant conditions in queries; move to ABAC or ReBAC only when the rules really require it.
:::

## 4. Case study: Single Sign-On for two web apps

### 4.1. The problem and the slides' design

Two web apps live at `sub1.domain.com` and `sub2.domain.com` and share one identity database. Requirements: (1) once U1 logs in on sub1, they are logged in on sub2; (2) in the same browser, U1 on sub1 and U2 on sub2 at the same time.

The slides' design: App 1 doubles as the authentication server. When U1 logs in on sub1, App 1 puts the token into a host-only cookie for `sub1.domain.com` and a `Domain=domain.com` cookie:

| Cookie for | After U1 logs in | After U2 logs in on sub2 |
| --- | --- | --- |
| domain.com | token1_u1 | token2_u2 (overwritten) |
| sub1.domain.com | token1_u1 | token1_u1 |
| sub2.domain.com | (none) | token2_u2 |

When U1 opens sub2, the browser sends the `domain.com` cookie, App 2 asks App 1 "is this token valid", and serves the resource once confirmed. When U2 logs in on sub2, each app follows one rule: **prefer my own host-only cookie, fall back to the parent-domain cookie**, so both users coexist.

### 4.2. What's right and what's wrong

The cookie mechanics are right: a cookie without `Domain` is host-only, and a `Domain=domain.com` cookie goes to every subdomain. If both cookies share a name, the browser sends both with no guaranteed order, so they need **different names** (`sid_sub1`, `sid_shared`) for the "prefer my own" rule to work at all. Outside the classroom there are three problems: every subdomain is trusted; it only works under one parent domain (an app on `otherbrand.com` means starting over); and App 2 depends on App 1 at runtime while both read the same password table. Requirement (2) is odd too: SSO means one person signs in once. The real need is usually "switch account" or "admin impersonates user" (with an audit log), and both should be designed explicitly rather than resting on cookie precedence.

:::pitfall[A parent-domain cookie makes every subdomain part of your security boundary]{level=senior}
Setting the token with `Domain=example.com` for SSO across subdomains means any subdomain (the blog, an agency-built landing page, a CNAME pointing at a cancelled service) receives the token and can overwrite that cookie. One taken-over subdomain is enough to steal sessions or force a victim into the attacker's session (cookie tossing). If you must share, limit it to tightly controlled hosts, use `Secure; HttpOnly; SameSite=Lax`, and audit DNS regularly; better, use a central IdP with a host-only `__Host-` cookie per app.
:::

### 4.3. The standard answer: a central IdP + OpenID Connect

Move login into an **Identity Provider** (Keycloak, Auth0, Okta, Entra ID, Cognito). The IdP is the only place holding passwords, MFA and the **global session**; each app is a client with its own session in its own host-only cookie and never reads the identity database.

```mermaid
sequenceDiagram
    participant B as Browser
    participant A1 as App 1
    participant A2 as App 2
    participant IdP as IdP
    B->>A1: Open app 1, no session
    A1-->>B: Redirect to IdP with state and code_challenge
    B->>IdP: Enter password and MFA
    IdP-->>B: Set global session, redirect to App 1 with code
    B->>A1: Callback with code
    A1->>IdP: Exchange code for ID token and access token with code_verifier
    B->>A2: Open app 2, no session
    A2-->>B: Redirect to IdP
    IdP-->>B: Global session exists, redirect to App 2 with code
```

The second time there's no password prompt because the browser already has a session at the IdP: that's SSO, and it works across any domains. **Logout** is the hard part: ending one app's session doesn't end the IdP session. OIDC offers RP-initiated logout (the app redirects to the `end_session_endpoint`), back-channel logout (the IdP calls each app server-to-server with a signed `logout_token`, the most reliable option), and front-channel logout via iframes (increasingly unreliable as browsers block third-party cookies). Large enterprises still use **SAML 2.0**: the same IdP idea, but exchanging signed XML assertions, which is heavy and easy to get wrong (XML signature wrapping). New systems should use OIDC; Keycloak can bridge both.

:::tradeoff[SSO via a parent-domain cookie, or via a central IdP with OIDC]{level=senior}
- **Parent-domain cookie + one app acting as auth server**: quick, no new component; limited to one parent domain, every subdomain inside the trust boundary, apps coupled to each other, logout and MFA are on you.
- **IdP + OIDC**: works across domains, passwords in one place, MFA and social login configured centrally, standard logout; the price is running an IdP (it needs HA) or paying for one, and understanding the flows properly.
Two internal apps with few users can live with the first; from three apps, or as soon as external users appear, go with an IdP.
:::

## 5. OAuth 2.0 and OpenID Connect

**OAuth 2.0 is delegation**: a user lets a client call an API on their behalf, with limited scope, without handing over a password. The result is an **access token** meant for the resource server. **OpenID Connect is an authentication layer on top of OAuth**: it adds the `openid` scope, an **ID token** (always a JWT) meant for the client that says who the user is (`sub`, `iss`, `aud`, `nonce`), plus the userinfo and discovery endpoints.

| | Access token | ID token |
| --- | --- | --- |
| Audience | Resource server (API) | Client (app) |
| Answers | What may be done (scope) | Who the user is |
| Format | JWT or opaque string | Always a JWT |

:::pitfall[Using an OAuth2 access token as proof of login]{level=senior}
Plain OAuth2 says nothing about identity: an access token only proves "someone granted some client access to an API", and it may have been issued to a different client. "Login with OAuth" implemented as "take an access token and call the profile API" has caused many account takeovers: the attacker brings a token issued to their own app and replays it into yours. For login, use OIDC and validate the ID token: signature, `iss`, `aud` equal to your client id, `exp`, `nonce`. Conversely, APIs must not accept ID tokens in place of access tokens.
:::

Grant types: **authorization code + PKCE** for every user-facing app (the client sends `code_challenge = SHA256(code_verifier)` and later the verifier when exchanging the code, so an intercepted code is useless; `state` protects the callback against CSRF); **client credentials** for service-to-service calls; **refresh token** (rotated for public clients); **device code** for TVs and CLIs. **Implicit** and **password** grants are deprecated (RFC 9700).

:::til[OAuth 2.1 bundles the best practices: PKCE everywhere, no implicit or password grants]{level=mid}
OAuth 2.1 (an IETF draft) adds no new concepts; it turns existing advice into the standard: authorization code must use PKCE for every client including confidential ones, the implicit and password grants are removed, redirect URIs must match exactly, refresh tokens for public clients must be rotated or sender-constrained, and bearer tokens never go in query strings.
:::

**Spring Boot 3.** A web app logging in through an IdP: declare `spring.security.oauth2.client.registration.<id>` and `provider.<id>.issuer-uri`, enable `.oauth2Login(...)`, and use `OidcClientInitiatedLogoutSuccessHandler` so logout also ends the IdP session. An API accepting tokens: set `spring.security.oauth2.resourceserver.jwt.issuer-uri`; Spring fetches the JWKS and checks signature, `iss` and `exp` (add a validator for `aud`):

```java
@Bean
SecurityFilterChain api(HttpSecurity http) throws Exception {
    return http
            .authorizeHttpRequests(a -> a
                    .requestMatchers(HttpMethod.POST, "/flights").hasAuthority("SCOPE_flights:create")
                    .anyRequest().authenticated())
            .oauth2ResourceServer(o -> o.jwt(Customizer.withDefaults()))   // scope -> SCOPE_*
            .sessionManagement(s -> s.sessionCreationPolicy(SessionCreationPolicy.STATELESS))
            .build();
}
```

Service-to-service: register a `client_credentials` grant and let `OAuth2AuthorizedClientManager` fetch, cache and renew tokens; since Spring Security 6.4 you plug it into `RestClient` with `OAuth2ClientHttpRequestInterceptor`. Don't cache tokens in a static field yourself.

## Exercises

### Homework: JWT + permission-based authorization

**The task (paraphrased)**: authenticate with JWT and authorize with roles + permissions. Users and permissions can be hard-coded (a map from username to a list of permissions). A login API returns a JWT containing the username, user id and scope. Each protected API declares the permission it needs; on each request, verify the token and then the permission.

**Solution** in plain JDK 21, to see every step Spring normally does for you: HS256 with `javax.crypto.Mac`, a server on `com.sun.net.httpserver`, and a route table declaring permissions. Three deliberate decisions: HS256 is pinned (the `alg` header is never trusted), signatures are compared with `MessageDigest.isEqual`, and an undeclared route returns 404 (deny by default).

```java
record User(long id, String password, List<String> permissions) {}
record Route(String method, String path, String permission) {}
record Principal(long userId, String username, Set<String> scopes) {}

static final Map<String, User> USERS = Map.of(
        "alice", new User(1, "alice-pw", List.of("flights:create", "flights:list")),
        "bob",   new User(2, "bob-pw",   List.of("flights:list")));
static final List<Route> ROUTES = List.of(
        new Route("GET", "/flights", "flights:list"), new Route("POST", "/flights", "flights:create"));

// issue(): payload {iss, sub, username, user_id, scope: "a b", iat, exp = iat + 600},
// token = b64url(header) + "." + b64url(payload) + "." + b64url(hmac(...))
static Optional<Principal> verify(String token, long now) {
    String[] parts = token.split("\\.");
    if (parts.length != 3 || !decode(parts[0]).contains("\"alg\":\"HS256\"")) return Optional.empty();
    if (!MessageDigest.isEqual(hmac(parts[0] + "." + parts[1]), B64D.decode(parts[2]))) return Optional.empty();
    Map<String, String> claims = parseClaims(decode(parts[1]));
    if (!ISSUER.equals(claims.get("iss")) || now >= Long.parseLong(claims.get("exp"))) return Optional.empty();
    return Optional.of(new Principal(Long.parseLong(claims.get("user_id")), claims.get("username"),
            Set.of(claims.get("scope").split(" "))));
}

static void api(HttpExchange ex) throws IOException {
    var route = ROUTES.stream().filter(r -> r.method().equals(ex.getRequestMethod())
            && r.path().equals(ex.getRequestURI().getPath())).findFirst();
    if (route.isEmpty()) { send(ex, 404, "not_found"); return; }
    String auth = ex.getRequestHeaders().getFirst("Authorization");
    if (auth == null) { send(ex, 401, "missing_token"); return; }
    var p = auth.startsWith("Bearer ")
            ? verify(auth.substring(7), Instant.now().getEpochSecond()) : Optional.<Principal>empty();
    if (p.isEmpty()) { send(ex, 401, "invalid_token"); return; }          // with WWW-Authenticate: Bearer
    if (!p.get().scopes().contains(route.get().permission())) { send(ex, 403, "insufficient_scope"); return; }
    send(ex, 200, "ok " + p.get().username());
}
```

Running `java AuthzServer.java` (JDK 21); `main` walks through the cases with `HttpClient` ("forged scope" means bob added `flights:create` to the payload and kept the old signature):

```text
POST /login   alice             -> 200 {"access_token":"eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3...
POST /login   wrong pw          -> 401 invalid_credentials
GET  /flights no token          -> 401 missing_token
GET  /flights bob               -> 200 ok bob
POST /flights bob               -> 403 insufficient_scope
POST /flights alice             -> 200 ok alice
POST /flights bob forged scope  -> 401 invalid_token
GET  /flights expired           -> 401 invalid_token
GET  /nope    alice             -> 404 not_found
```

The payload is just Base64url, so bob can read and edit it, but the old signature no longer matches. **401** means "I don't know who you are" (missing, invalid or expired token); **403** means "I know who you are, and you can't do this". What a senior would improve: a secret of at least 256 bits from a secret manager with a `kid` for key rotation, or RS256/ES256 so other services only need the public key; passwords hashed with Argon2id or bcrypt ([part 2](/en/posts/luu-mat-khau-va-ma-hoa-du-lieu-ca-nhan)); a proven JWT library (Nimbus) instead of hand parsing; checks for `aud`, `nbf` and clock skew; permissions loaded from the DB with the schema in section 2; and ownership checks.

**The same homework in Spring Security 6** (written from the documentation, not run): login signs the token with a `JwtEncoder` (`NimbusJwtEncoder` with an `ImmutableSecret`), and verification is the resource server setup from section 5:

```java
var claims = JwtClaimsSet.builder()
        .issuer(ISSUER).subject(String.valueOf(user.id()))
        .issuedAt(now).expiresAt(now.plus(Duration.ofMinutes(10)))
        .claim("username", user.username()).claim("user_id", user.id())
        .claim("scope", String.join(" ", user.permissions())).build();
String token = jwtEncoder.encode(JwtEncoderParameters.from(
        JwsHeader.with(MacAlgorithm.HS256).build(), claims)).getTokenValue();

@PreAuthorize("hasAuthority('SCOPE_flights:create')")
@PostMapping("/flights")
FlightDto create(@RequestBody @Valid CreateFlight cmd) { ... }
```

By default `JwtGrantedAuthoritiesConverter` splits the `scope` claim into `SCOPE_...` authorities; to read another claim or change the prefix, configure it inside a `JwtAuthenticationConverter`.

### Exercise 2: SSO when an app lives on another domain

A third app arrives at `partner-portal.com`. Why does the parent-domain cookie design break, and what replaces it?

**Solution**: cookies for `domain.com` are never sent to `partner-portal.com`. Run Keycloak at `sso.domain.com` with three clients (exact-match redirect URIs), authorization code + PKCE, each app's own session in a host-only `__Host-SESSION` cookie, APIs as resource servers checking `iss` and `aud`, and back-channel logout enabled. User data moves to the IdP; apps keep only the IdP `sub` as the link key.

## Interview questions

### Junior

:::interview[How does authentication differ from authorization?]{level=junior}
Authentication establishes who you are; authorization decides what you may do to which resource, and runs after authentication. At the airport: the security checkpoint checks your ID, the gate checks your boarding pass. In HTTP: missing or invalid identity is 401, valid identity without the right is 403.
:::

:::interview[What is RBAC and where does it fall short?]{level=junior}
Users are assigned roles and each feature allows some roles. Simple and easy to explain. It falls short with overlapping roles, role explosion when you need fine distinctions, and, if roles are checked directly in code, every access change needs a redeploy.
:::

:::interview[What is SSO?]{level=junior}
Sign in once, use many applications. An identity provider holds a global session; a second app redirects the user to the IdP, which sees they're already signed in and returns straight away. The common protocols are OpenID Connect and SAML.
:::

### Mid

:::interview[Why check permissions rather than roles in code?]{level=mid}
Permissions (`flights:create`) map to features, so they're stable; roles are sets of permissions stored in the DB, so they can change at runtime. Granting a role a new right is a row of data rather than a deploy, and role explosion stays out of the code.
:::

:::interview[How does OAuth 2.0 differ from OpenID Connect?]{level=mid}
OAuth is delegation: a client calls an API on a user's behalf with limited scope, and gets an access token meant for the resource server. OIDC is authentication on top of OAuth: the `openid` scope and an ID token (a JWT) telling the client who the user is. Use the ID token for login and the access token for API calls.
:::

:::interview[Why does the authorization code flow need PKCE?]{level=mid}
The code travels through a browser redirect, so it can be intercepted (a malicious app registering the same URL scheme, logs). PKCE makes the client send `SHA256(code_verifier)` up front and the verifier when exchanging the code; a stolen code without the verifier gets no token. OAuth 2.1 requires PKCE for every client.
:::

### Senior

:::interview[`GET /bookings/{id}` already has `hasAuthority('bookings:read')`. What's missing?]{level=senior}
An object-level check: a user who changes the id reads someone else's booking (an IDOR, part of A01 Broken Access Control). Put the ownership or tenant condition into the query, return 404 when nothing matches, and keep a test where user A requests user B's id.
:::

:::interview[Should permissions live in the JWT or be looked up per request?]{level=senior}
In the token there's no DB call, but tokens grow and permissions only update when the token expires. Per-request lookup (with a short-TTL cache) keeps tokens small and revocation fast, at the cost of latency. A balance: 5–15 minute access tokens with coarse permissions, sensitive actions re-checked against the source of truth, permissions re-checked on refresh, and a deny list by `sub`/`jti` for emergencies.
:::

:::interview[Assess an SSO design based on a parent-domain cookie.]{level=senior}
It works because a `Domain=domain.com` cookie reaches every subdomain. But every subdomain can read and overwrite the token (subdomain takeover, cookie tossing), it doesn't extend to other domains, the apps are coupled through a shared DB and an app doubling as auth server, and logout and MFA are home-made. The standard design: a central IdP, OIDC authorization code + PKCE, a host-only session per app, back-channel logout.
:::

:::interview[What does logout involve in an SSO system?]{level=senior}
There are per-app sessions, the IdP's global session and the tokens already issued. Ending an app session without ending the IdP session just signs the user straight back in. Use RP-initiated logout for the IdP session, back-channel logout to notify the other apps, short-lived access tokens, and refresh token revocation.
:::

## Useful phrases for interviews

- "Authentication tells us who you are; authorization decides what you can do, and to which data."
- "Our code checks permissions, never role names, so access changes are data changes rather than deploys."
- "A permission says you may read bookings; an ownership check says you may read *this* booking."
- "Putting permissions in the token trades revocation speed for fewer lookups."
- "Sharing a cookie on the parent domain puts every subdomain inside the trust boundary."
- "OAuth is delegation; OpenID Connect adds authentication with the ID token."
- "Every user-facing client uses the authorization code flow with PKCE."
- "Logout in SSO has to end the IdP session too, ideally with back-channel logout."
- "We return 401 when we don't know who you are and 403 when we do but you lack the permission."

---

Notes based on the Advanced Backend course (Ronin Engineer), rewritten in my own words.
