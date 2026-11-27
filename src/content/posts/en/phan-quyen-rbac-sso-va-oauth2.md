---
title: "Authorization, SSO and OAuth2: from RBAC to OpenID Connect"
description: "Why checking roles isn't enough and changing an id in the URL leaks other users' data: roles + permissions, ownership checks, ABAC/ReBAC, parent-domain-cookie SSO versus a central IdP + OpenID Connect, OAuth2 versus OIDC, OAuth 2.1 and Spring Security 7; how to review AI-written authorization code."
date: 2026-11-18
area: security
level: senior
kind: practice
series: backend-advanced
tags: [rbac, permission-based-access, sso, oauth2, openid-connect]
---

> **Backend security** series: [1. Encoding, hashing, encryption and signatures](/en/posts/ma-hoa-hash-va-chu-ky-so) · [2. Storing passwords and encrypting personal data](/en/posts/luu-mat-khau-va-ma-hoa-du-lieu-ca-nhan) · [3. Web attacks and the OWASP Top 10](/en/posts/tan-cong-web-va-owasp-top-10) · [4. Authentication: sessions, cookies and JWT](/en/posts/xac-thuc-session-cookie-va-jwt) · **5. Authorization, SSO and OAuth2**

:::summary
```mermaid
flowchart LR
  A["Who are you: token"] --> P["What may you do: permission"]
  P --> O["On which object: owner, tenant"]
  O --> D["Data"]
```

- Authorization asks three questions: who you are, what kind of action you may take, on which object. Missing the third is an IDOR.
- Default: code checks permissions (`flights:create`), roles are data changed at runtime; ownership and tenant live in the query.
- Permissions in a JWT stay stale until it expires; use 5–15 minute access tokens and re-check sensitive actions.
- SSO via a parent-domain cookie trusts every subdomain; the standard answer is a central IdP + OpenID Connect.
- OAuth2 is delegation (access token), OIDC is authentication (ID token); every client uses authorization code + PKCE.

**Read on if:** your API takes ids from the client, you are about to add SSO, or you are about to review Spring Security code written by AI.
:::

::::sheet
### Plain RBAC and its limits
**RBAC** (role-based access control) assigns roles to users, and code states which role may call which API. Simple, but roles are **hard-coded**.

- Overlapping roles: OPERATOR and SUPPORT differ by one right.
- Role explosion: `OPERATOR_HN`, `OPERATOR_READONLY`… hundreds of roles.
- Changing access means editing `@PreAuthorize` and redeploying.

### Roles plus permissions
**Permission = resource + action** (`flights:create`), **role = a set of permissions**. Code only checks permissions, so it stays stable; roles are data changed at runtime.

```mermaid
flowchart TD
  U["User"] -->|"role_binding"| R["Role: OPERATOR"]
  R -->|"permission_binding"| P1["flights:create"]
  R --> P2["flights:read"]
  C["@PreAuthorize hasAuthority"] --> P1
```

### Object-level access: IDOR
`bookings:read` says you may read bookings, not **which** booking. Checking only the permission is an **IDOR**: change the id in the URL and read someone else's data.

```java
@PreAuthorize("hasAuthority('bookings:read')")
BookingDto get(long id, Jwt jwt) {
  return bookings
    .findByIdAndOwnerId(id, userId(jwt))
    .map(BookingDto::from)
    .orElseThrow(() -> notFound()); // 404
}
```

### Permissions in the JWT or not
Putting permissions in the token avoids DB calls, but they stay **stale until the token expires**. Most systems combine both.

| Approach | Gain | Cost |
| --- | --- | --- |
| Permissions in token | No DB call | Big token, stale rights |
| Look up per request | Near-instant revocation | One more lookup |
| Combined | 5–15 min tokens, re-check sensitive actions | More moving parts |

### SSO, OAuth2 and OIDC
A parent-domain cookie works only within one domain and trusts every subdomain. The standard answer: a **central IdP** holds the global session, and apps talk to it via **OpenID Connect**.

| | Access token | ID token |
| --- | --- | --- |
| Meant for | API (resource server) | Client (app) |
| Answers | What you may do | Who you are |
| Format | JWT or opaque | Always JWT |

### Remember
- 401: we don't know who you are; 403: we do, no right.
- Authorization code + PKCE for every user-facing client.
- Client credentials for service-to-service calls.
- Implicit and password grants are gone (RFC 9700, OAuth 2.1; Spring Security 7 removed the password grant).
### Interview points
- Why check permissions, not roles? → Permissions are stable; roles are runtime data.
- OAuth2 vs OIDC? → OAuth2 delegates access, OIDC authenticates with an ID token.
- Why does the code flow need PKCE? → An intercepted code is useless without the verifier.
### Common mistakes
- Checking the permission but not ownership: IDOR, reading other users' bookings.
- Using an access token as proof of login: account takeover.
- Putting tokens in a parent-domain cookie: one taken-over subdomain steals sessions.
::::

## 1. The real problem

A booking API checks `hasAuthority('bookings:read')` and returns `findById(id)`. A customer changes `/bookings/1042` to `/bookings/1043` and scripts the whole range: 38,000 bookings leak overnight. Tests stay green, because every test calls as the booking's owner.

## 2. Why authorized requests still leak data

**Key idea:** "what may you do" and "on which object" are different questions; a permission only answers the first.

The OWASP Top 10 puts **Broken Access Control** at number one in both 2021 and 2025 (the 2025 edition folds SSRF into it). Express, Django, Go or Spring all break the same way when the query lacks an ownership condition.

```mermaid
flowchart LR
  R[Request] --> N{"Authenticated: valid token?"}
  N -->|no| E401[401]
  N -->|yes| P{"Has the permission?"}
  P -->|no| E403[403]
  P -->|yes| O{"Object belongs to user or tenant?"}
  O -->|no| E404[404]
  O -->|yes| OK[200]
```

| Question | Answered by | Missing it means |
| --- | --- | --- |
| Who are you | Authentication: session, JWT, IdP | Anyone can call the API |
| What kind of action | A permission (`bookings:read`) | Regular users call admin APIs |
| On which object | `owner_id`, `tenant_id` conditions in the query | **IDOR**: change the id, read someone else's data |
| Is the right still valid | Short-lived tokens, re-checks for sensitive actions | A leaver still calls APIs for hours |

## 3. Mental model

**Key idea:** pick the simplest model that can express the rule; for every id from the client, always ask "whose is it".

| Model | Use when | Don't use when |
| --- | --- | --- |
| Plain RBAC (check roles) | Internal systems, 2–3 roles, rarely changing | Roles start overlapping or access changes on request |
| Roles + permissions | The default for most backends | Rules depend on attributes or relationships |
| **ABAC** (OPA, Cedar) | Attribute rules: branch, working hours | You need a quick answer to "who can do what" |
| **ReBAC** (OpenFGA, SpiceDB) | Sharing and hierarchies: a parent folder grants its files | Relationships are simple and one `owner_id` column is enough |
| Parent-domain cookie for SSO | Two internal apps under one domain | Any app on another domain, or external users |
| IdP + OpenID Connect | Three or more apps, MFA, social login, partners | A single app that doesn't need SSO yet |

Two rules: deny undeclared routes by default; put ownership and tenant **in the query** and return 404 so you don't reveal that the object exists.

## 4. In Java

**Key idea:** Spring Security 7 (shipped with Spring Boot 4) checks the token and permission in the filter chain; ownership is still the query's job.

```java
@Bean
SecurityFilterChain api(HttpSecurity http) throws Exception {
    return http
        .authorizeHttpRequests(a -> a
            .requestMatchers(HttpMethod.POST, "/flights").hasAuthority("SCOPE_flights:create")
            .anyRequest().authenticated())
        .oauth2ResourceServer(o -> o.jwt(Customizer.withDefaults())) // scope -> SCOPE_*
        .sessionManagement(s -> s.sessionCreationPolicy(SessionCreationPolicy.STATELESS))
        .build();
}

@GetMapping("/bookings/{id}")
@PreAuthorize("hasAuthority('SCOPE_bookings:read')")   // needs @EnableMethodSecurity
BookingDto get(@PathVariable long id, @AuthenticationPrincipal Jwt jwt) {
    return bookings.findByIdAndOwnerId(id, Long.parseLong(jwt.getSubject())) // ownership in the query
        .map(BookingDto::from)
        .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND));
}
```

Other languages: Node.js has `express-oauth2-jwt-bearer`; Go has `coreos/go-oidc`; C# has `AddJwtBearer` and policies. Everywhere, the ownership condition lives in the query.

::::deep[Case study, plain RBAC: schema, `hasRole` and the `ROLE_` prefix]
A flight system has admins, operations staff and customers:

```sql
CREATE TABLE app_user (user_id BIGINT PRIMARY KEY, username VARCHAR(64) NOT NULL UNIQUE);
CREATE TABLE role     (role_id BIGINT PRIMARY KEY, role_name VARCHAR(64) NOT NULL UNIQUE);
CREATE TABLE role_binding (
    user_id BIGINT NOT NULL REFERENCES app_user(user_id),
    role_id BIGINT NOT NULL REFERENCES role(role_id),
    PRIMARY KEY (user_id, role_id)
);
```

The token carries a `"roles": ["ADMIN"]` claim; Spring Security (6 and 7) needs `@EnableMethodSecurity`:

```java
@PreAuthorize("hasAnyRole('ADMIN', 'OPERATOR')")
@PostMapping("/flights")
FlightDto create(@RequestBody @Valid CreateFlight cmd) { ... }
```

| Limitation | Example |
| --- | --- |
| Overlapping roles | OPERATOR and SUPPORT differ by one cancel-ticket right |
| Role explosion | `OPERATOR_HN`, `OPERATOR_READONLY`… hundreds of roles |
| Changes need a deploy | Edit `@PreAuthorize`, then redeploy |

:::pitfall[`hasRole('ADMIN')` checks the authority `ROLE_ADMIN`, not `ADMIN`]{level=mid}
`hasRole('ADMIN')` adds a prefix and looks for the authority `ROLE_ADMIN`; `hasAuthority('ADMIN')` matches the exact string. If your converter maps the `roles` claim to `ADMIN` without the prefix, every `hasRole` returns 403 even though the token is fine.

The resource server maps each scope to `SCOPE_<scope>` by default, so scope checks must read `hasAuthority('SCOPE_flights:create')`. Pick one convention, configure `JwtGrantedAuthoritiesConverter` to match, and test both the allowed and the denied case.
:::

Role explosion means hundreds of roles nobody dares delete. When roles travel through a JWT into Spring Security, the `ROLE_` prefix is a common mistake.
::::

::::deep[Case study, roles + permissions: schema, rights in the token and revocation]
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

The code says `@PreAuthorize("hasAuthority('flights:create')")` and never changes again; letting SUPPORT cancel tickets is one `INSERT INTO permission_binding`. A tested Spring version: [rotating refresh tokens and permission-based authorization](/en/posts/refresh-token-xoay-vong-va-phan-quyen-spring).

| Where permissions live | Gain | Cost |
| --- | --- | --- |
| In the token (`scope` claim) | No DB call | Big tokens, **stale until expiry** |
| Looked up per request (DB/cache) | Near-instant revocation | One extra lookup |
| Combined | 5–15 minute tokens, sensitive actions re-checked | More complex |

- That Spring version loads permissions from the database through a custom `AuthorizationManager`, combined with `@PreAuthorize`. Since Spring Security 7 the method to implement is `AuthorizationManager#authorize` (`check` was removed).
- Limitations: the finer the resources, the harder the permission list is to manage; **field-level** control (see a flight but not its cost price) has no direct expression.
- Permissions in the token: every service can read them; past 8 KB of headers you hit the default limit of many proxies and Tomcat.
- Token carries identity only: look permissions up in the DB or a short-TTL cache (evicted when bindings change); small tokens, one extra lookup on the hot path.
- Combined: access tokens carry coarse permissions; sensitive actions (moving money, deleting data) are re-checked at call time; emergency revocation through a deny list keyed by `sub` or `jti`.

:::pitfall[Changing permissions in the DB doesn't change tokens already issued]{level=mid}
Removing a user's role in the DB does nothing to the token they hold: it stays valid with the old permissions until `exp`. The classic story: someone leaves the company and can still call admin APIs for hours because access tokens live for 24 hours.

The fix: short access tokens, re-check current permissions when exchanging a refresh token, and check sensitive operations against the source of truth.
:::
::::

::::deep[Ownership, multi-tenancy, ABAC, ReBAC and field-level access]
:::pitfall[Checking a permission without checking ownership is an IDOR]{level=senior}
Every endpoint that takes an id from the client must check the user–object relationship: a condition in the query (`WHERE id = ? AND owner_id = ?`, or `@TenantId` in Hibernate 6 and later), returning 404. Test: user A requests user B's id and expects 404.
:::

- IDOR stands for Insecure Direct Object Reference. `hasAuthority('bookings:read')` answers "may this user read bookings", not "may they read booking 42". The relationship to check: owner, same tenant. Return 404 so you don't reveal that the object exists.
- Comparison: **plain RBAC** is simple and enough for internal systems with few roles, but changes need a deploy and roles tend to explode. **Roles + permissions**: stable code, runtime changes; the default for most backends, but it can't express ownership or context by itself. **ABAC**: policies are hard to read, hard to test, and make "who can do what" hard to answer. **ReBAC**: fits sharing and hierarchies; you must sync relationships into the authorization system and accept extra latency. Move to ABAC or ReBAC only when the rules really require it.

**Multi-tenancy.** In SaaS every permission is scoped to a tenant: `role_binding` gets a `tenant_id`, the token carries the active tenant, every query filters by it. PostgreSQL Row-Level Security (the DB filters rows by policy) makes a good second line of defence.

**ABAC and ReBAC.**

- **ABAC** (Attribute-Based): "the Hanoi branch may only edit flights departing HAN, during working hours". Usually moved into a policy engine such as Open Policy Agent or AWS Cedar.
- **ReBAC** (Relationship-Based): sharing a parent folder grants access to the files inside. Built on the Google Zanzibar model; open-source options are OpenFGA and SpiceDB.
- **Field-level access** usually belongs in the response layer: permission-specific DTOs, masked fields when a right is missing. Never rely on the frontend hiding a column.
::::

::::deep[Case study, SSO with a parent-domain cookie: step by step and what's wrong]
Two web apps at `sub1.domain.com` and `sub2.domain.com` share one identity database. Requirements: (1) once U1 logs in on sub1, they are logged in on sub2; (2) in the same browser, U1 on sub1 and U2 on sub2 at the same time. A common design: App 1 doubles as the auth server and puts the token into a host-only cookie and a `Domain=domain.com` cookie; App 2 receives the parent-domain cookie and asks App 1.

| Cookie for | After U1 logs in | After U2 logs in on sub2 |
| --- | --- | --- |
| domain.com | token1_u1 | token2_u2 (overwritten) |
| sub1.domain.com | token1_u1 | token1_u1 |
| sub2.domain.com | (none) | token2_u2 |

When U1 opens sub2, the browser sends the `domain.com` cookie, App 2 asks App 1 "is this token valid", and serves the resource once confirmed. When U2 logs in on sub2, each app follows one rule: **prefer my own host-only cookie, fall back to the parent-domain cookie**, so both users coexist.

A host-only cookie (no `Domain`) is sent back only to that exact host; a `Domain=domain.com` cookie goes to every subdomain. If both cookies share a name, the browser sends both with no guaranteed order. So they need **different names** (`sid_sub1`, `sid_shared`) for the "prefer my own" rule to work at all.

Requirement (2) is odd too: SSO means one person signs in once. The real need is usually "switch account" or "admin impersonates user" (with an audit log). Both should be designed explicitly rather than resting on cookie precedence.

| Problem | Consequence |
| --- | --- |
| Every subdomain is trusted | It can read and overwrite the token |
| One parent domain only | An app on `otherbrand.com` means starting over |
| Apps are coupled | App 2 needs App 1 at runtime, shared password table |

:::pitfall[A parent-domain cookie makes every subdomain part of your security boundary]{level=senior}
With the token set on `Domain=example.com`, one taken-over subdomain (subdomain takeover) is enough to steal sessions or force a victim into the attacker's session (cookie tossing). Better: a central IdP with a host-only `__Host-` cookie per app.
:::

- The cookie mechanics in the design above are right; the three problems show up as the system grows. App 1 and App 2 both read the same password table.
- Any subdomain (the blog, an agency-built landing page, a CNAME pointing at a cancelled service) receives the token and can overwrite it.
- If you must share: limit it to tightly controlled hosts, use `Secure; HttpOnly; SameSite=Lax`, and audit DNS regularly.
::::

::::deep[The standard answer: a central IdP + OpenID Connect, logout and SAML]
The **Identity Provider** (IdP: Keycloak, Auth0, Okta, Entra ID, Cognito) is the only place holding passwords, MFA and the **global session**; each app is a client with its own session and host-only cookie.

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

The second time there's no password prompt because the browser already has a session at the IdP: that's SSO, across any domains. **Logout** is the hard part: ending one app's session doesn't end the IdP session. Two internal apps with few users can live with the cookie; from three apps, or with external users, go with an IdP.

- Apps never read the identity database. An IdP is a service dedicated to sign-in.
- **Parent-domain cookie + one app acting as auth server**: quick, no new component; limited to one parent domain, every subdomain inside the trust boundary, apps coupled to each other, logout and MFA are on you.
- **IdP + OIDC**: works across domains, passwords in one place, MFA and social login configured centrally, standard logout. The price is running an IdP (it needs HA) or paying for one, and understanding the flows properly. Since Spring Security 7, Spring Authorization Server is part of Spring Security, so building your own IdP on Spring is also an option.

- **RP-initiated logout**: the app redirects to the IdP's `end_session_endpoint` to end the global session.
- **Back-channel logout**: the IdP calls each app server-to-server with a signed `logout_token`. The most reliable option.
- **Front-channel logout**: the IdP loads an iframe for each app. Increasingly unreliable as browsers block third-party cookies.

Large enterprises still use **SAML 2.0**: the same IdP idea, but exchanging signed XML assertions, which is heavy and easy to get wrong (XML signature wrapping). New systems should use OIDC; Keycloak can bridge both. Spring Security 7 only supports OpenSAML 5.
::::

::::deep[OAuth 2.0 and OpenID Connect: two tokens, grant types, PKCE, OAuth 2.1]
OAuth 2.0 is **delegation** (an access token to call an API with limited scope); OpenID Connect is **authentication** on top of OAuth, adding an ID token that says who the user is. It's like giving a valet a spare key: it starts the car, but doesn't prove the holder owns it.

| | Access token | ID token |
| --- | --- | --- |
| Audience | Resource server (API) | Client (app) |
| Answers | What may be done (scope) | Who the user is |
| Format | JWT or opaque string | Always a JWT |

:::pitfall[Using an OAuth2 access token as proof of login]{level=senior}
The attacker brings an access token issued to their own app and replays it into yours. For login, validate the ID token: signature, `iss`, `aud` equal to your client id, `exp`, `nonce`.
:::

| Grant type | Use for |
| --- | --- |
| **Authorization code + PKCE** | Every user-facing client, confidential ones included |
| **Client credentials** | Service-to-service calls |
| **Refresh token** | Renewal; rotated or sender-constrained for public clients |
| **Device code** | TVs, CLIs |
| **Implicit**, **password** | Gone: RFC 9700 (Jan 2025) forbids the password grant and advises against implicit; OAuth 2.1 removes both |

PKCE: the client sends `code_challenge = SHA256(code_verifier)` and later the verifier when exchanging the code, so an intercepted code is useless. A grant type is the way a client asks for a token; `state` protects the callback against CSRF.

- OIDC adds the `openid` scope, an **ID token** (always a JWT, carrying `sub`, `iss`, `aud`, `nonce`), and the userinfo and discovery endpoints. An access token only proves "someone granted some client access to an API". "Login with OAuth" implemented as "take an access token and call the profile API" has caused many account takeovers. Conversely, APIs must not accept ID tokens in place of access tokens.

:::til[OAuth 2.1 bundles the best practices: PKCE everywhere, no implicit or password grants]{level=mid}
OAuth 2.1 is still an IETF draft (-17, October 2026), not an RFC. It adds no new concepts; it turns the advice of RFC 9700 (OAuth 2.0 Security Best Current Practice, January 2025) into the standard:

- PKCE is required for every client, including confidential ones.
- The implicit and password grants are removed.
- Redirect URIs must match exactly.
- Refresh tokens for public clients must be rotated or sender-constrained.
- Bearer tokens never go in query strings.
:::
::::

::::deep[Spring Boot 4 and Spring Security 7: setup and what changed]
Spring Security 7.0 shipped with Spring Boot 4.0 (November 2025). The changes that touch this post:

| Change | Consequence |
| --- | --- |
| `and()` removed from the `HttpSecurity` DSL | Lambda style only: `.csrf(c -> ...)`, `.oauth2ResourceServer(o -> ...)` |
| `authorizeRequests` removed | Use `authorizeHttpRequests` |
| `AntPathRequestMatcher`, `MvcRequestMatcher` removed | Use `PathPatternRequestMatcher` (or `requestMatchers("/path")`) |
| Password grant removed from the OAuth2 client | Move to authorization code + PKCE or client credentials |
| Spring Authorization Server merged into Spring Security, PKCE on by default | Building an IdP no longer needs a separate project |
| MFA support added | Require extra factors for some URLs right in the configuration |

**A web app logging in through an IdP**: declare `spring.security.oauth2.client.registration.<id>` and `provider.<id>.issuer-uri`, enable `.oauth2Login(...)`, and use `OidcClientInitiatedLogoutSuccessHandler` so logout also ends the IdP session. Public clients get PKCE automatically; enable it for confidential clients with `OAuth2AuthorizationRequestCustomizers.withPkce()`.

**An API accepting tokens**: set `spring.security.oauth2.resourceserver.jwt.issuer-uri`. Spring fetches the JWKS and checks signature, `iss` and `exp`; check `aud` with `spring.security.oauth2.resourceserver.jwt.audiences` or a custom validator. The filter chain in section 4 is the full setup.

**Service-to-service**: register a `client_credentials` grant and let `OAuth2AuthorizedClientManager` fetch, cache and renew tokens. Since Spring Security 6.4, plug it into `RestClient` with `OAuth2ClientHttpRequestInterceptor`; Spring Security 7 adds OAuth2 support for HTTP Service Clients (`@ClientRegistrationId` can sit on the interface). Don't cache tokens in a static field yourself.

Login signs its own token with a `JwtEncoder` (`NimbusJwtEncoder` with an `ImmutableSecret`; Spring Security 7 adds a builder for `NimbusJwtEncoder`), and verification is the resource server above. Written from the documentation, not run:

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

By default `JwtGrantedAuthoritiesConverter` splits the `scope` claim into `SCOPE_...` authorities. To read another claim or change the prefix, configure it inside a `JwtAuthenticationConverter`.
::::

::::deep[Plain JDK 21+ demo: JWT + permission-based authorization, with a test run]
The task: authenticate with JWT and authorize with roles + permissions. Users and permissions can be hard-coded (a map from username to a list of permissions). A login API returns a JWT containing the username, user id and scope. Each protected API declares the permission it needs; on each request, verify the token and then the permission.

The idea: pin HS256 (never trust the `alg` header), compare signatures with `MessageDigest.isEqual`, and return 404 for undeclared routes (deny by default). HS256 with `javax.crypto.Mac`, a server on `com.sun.net.httpserver`, and a route table declaring permissions.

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

The payload is just Base64url, so bob can read and edit it, but the old signature no longer matches.

What a senior would improve:

- A secret of at least 256 bits from a secret manager with a `kid` for key rotation, or RS256/ES256 so other services only need the public key.
- Passwords hashed with Argon2id or bcrypt ([part 2](/en/posts/luu-mat-khau-va-ma-hoa-du-lieu-ca-nhan)).
- A proven JWT library (Nimbus) instead of hand parsing; checks for `aud`, `nbf` and clock skew.
- Permissions loaded from the DB with the schema above; and ownership checks.
::::

## 5. Working with AI

**Key idea:** AI-written security config runs and the "right user gets 200" test is always green; you must check the denied cases, ownership, and APIs Spring Security 7 removed.

**Give to AI:** a test matrix (route × role × owner/non-owner), a `JwtAuthenticationConverter` for the convention you chose, migrating `and()` and `authorizeRequests` configs to the lambda style.

**Check yourself in AI-written code:**

- [ ] Queries by a client-supplied id include `owner_id` or `tenant_id`: `grep -n "findById("`.
- [ ] There is a "user A requests user B's id → 404" test, not just owner tests.
- [ ] `hasRole` and `hasAuthority` match the prefix the converter produces (`ROLE_`, `SCOPE_`).
- [ ] Undeclared routes are denied: the chain ends with `.anyRequest().authenticated()` or `denyAll()`.
- [ ] Login validates the ID token (`iss`, `aud`, `exp`, `nonce`); the API checks the access token's `aud`.
- [ ] No implicit, password grant, `and()`, `authorizeRequests`, `AntPathRequestMatcher` (removed in Spring Security 7).
- [ ] Access tokens live 5–15 minutes; sensitive rights are re-checked against the source of truth.

**Sample prompt:**

```text
Below are the SecurityFilterChain and three controllers of a booking API on Spring Boot 4, Spring Security 7.
1. Build a table: each route, the permission it needs, and where the ownership or tenant condition is checked.
2. Flag every route that takes an id from the client but doesn't filter the query by owner.
3. Check authority prefixes: what the converter produces versus what @PreAuthorize looks for.
4. Write MockMvc tests for the denied cases: no token 401, missing permission 403, not the owner 404.
Don't change the code until I agree with the table.
```

## 6. Exercises for the AI era

**Key idea:** train judgment: review an AI-written endpoint, choose between two SSO designs, read a revocation incident.

### Exercise 1: Review a cancel-booking endpoint written by AI

AI describes the endpoint below as "only ADMIN or the booking's owner can cancel". The project's converter maps the `roles` claim to authorities without a prefix (`ADMIN`). Find the bugs, name the tests that prove them, and fix them.

```java
@DeleteMapping("/bookings/{id}")
@PreAuthorize("hasRole('ADMIN') or hasAuthority('SCOPE_bookings:cancel')")
void cancel(@PathVariable long id) {
    Booking b = bookings.findById(id).orElseThrow(NotFound::new);
    b.cancel();
    bookings.save(b);
}
```

::::deep[Solution to Exercise 1]
- **IDOR**: any customer with `bookings:cancel` can cancel anyone's booking, because `findById(id)` doesn't filter by owner. Fix: `findByIdAndOwnerId(id, userId(jwt))`, returning 404.
- **Prefix**: `hasRole('ADMIN')` looks for `ROLE_ADMIN`, but the converter produces `ADMIN`, so real admins always get 403. Fix: `hasAuthority('ADMIN')`, or configure the converter to add the `ROLE_` prefix.
- Admins cancelling other people's bookings need a separate branch: check the admin right first, write an audit log, and only then use `findById`.
- Tests: customer A cancels customer B's booking → expect 404; an admin cancels any booking → 204; a customer without the scope → 403; no token → 401.
::::

### Exercise 2: Choose between two SSO designs when an app lives on another domain

`sub1.domain.com` and `sub2.domain.com` share SSO through a parent-domain cookie; an app at `partner-portal.com` is coming. AI offers two options. A: App 1 adds an endpoint the new app calls to ask about the token. B: run an IdP (Keycloak) and move all three apps to OIDC. Which do you pick, why, and what would change your choice?

::::deep[Solution to Exercise 2]
Cookies for `domain.com` are never sent to `partner-portal.com`, so A forces you to pass the token in a URL or invent your own session-transfer protocol: easy to leak tokens, and every subdomain is still trusted.

Pick B: run Keycloak at `sso.domain.com` with three clients (exact-match redirect URIs), authorization code + PKCE, each app's own session in a host-only `__Host-SESSION` cookie. APIs are resource servers checking `iss` and `aud`, with back-channel logout enabled. User data moves to the IdP; apps keep only the IdP `sub` as the link key.

The choice changes if the third app is temporary and can live under `domain.com` (then the cookie is still tolerable), or if the team can't run a highly available IdP (then use a managed IdP instead of self-hosting).
::::

### Exercise 3: Read a revocation incident

An operations employee leaves at 9:00 and an admin removes their role in the DB at 9:05. The audit log shows the account still calling `POST /flights` successfully at 11:40. Access tokens live 24 hours and carry a `scope` claim; the API checks only the signature and `exp`. Diagnose it, say what you do in the next 15 minutes, and fix the root cause.

::::deep[Solution to Exercise 3]
- **Cause**: the token issued before 9:05 still carries `flights:create` and is valid until the next day; the API never re-checks rights, so the DB change has no effect.
- **Next 15 minutes**: add the account's `sub` to a deny list the resource server checks (or rotate the signing key if there is no deny list, accepting that everyone must log in again); revoke refresh tokens and the IdP session; review the audit log from 9:00 to see what was changed.
- **Root fix**: 5–15 minute access tokens; re-check current rights when exchanging a refresh token; check sensitive operations (creating flights, moving money) against the source of truth; make the offboarding process call the IdP's revocation API rather than only editing the role table.
::::

## Remember

- [ ] Explain why checking permissions is more stable than checking roles.
- [ ] Explain why `hasAuthority('bookings:read')` isn't enough, and fix the IDOR in the query.
- [ ] Choose between permissions in the JWT and per-request lookup; revoke access fast.
- [ ] Name three weaknesses of parent-domain-cookie SSO; draw the IdP + OIDC + PKCE flow.
- [ ] Tell an access token from an ID token: who uses it, which question it answers.
- [ ] Name what Spring Security 7 removed and the status of OAuth 2.1.
- [ ] Review AI-written authorization code with the checklist in section 5 and demand tests for denied cases.

## References

- [Spring Security 7.0: What's New](https://docs.spring.io/spring-security/reference/7.0/whats-new.html)
- [Spring Security: Configuration Migrations (7.0)](https://docs.spring.io/spring-security/reference/migration-7/configuration.html)
- [RFC 9700: OAuth 2.0 Security Best Current Practice](https://datatracker.ietf.org/doc/rfc9700/)
- [draft-ietf-oauth-v2-1: The OAuth 2.1 Authorization Framework](https://datatracker.ietf.org/doc/draft-ietf-oauth-v2-1/)
- [OWASP Top 10:2025, A01 Broken Access Control](https://owasp.org/Top10/2025/)

Further reading for the AI era: [Prompt injection and LLM application security](/en/posts/prompt-injection-va-bao-mat-ung-dung-llm), when untrusted input reaches an LLM with tools.
- [Spring Boot: Common Application Properties](https://docs.spring.io/spring-boot/appendix/application-properties/index.html): `spring.security.oauth2.resourceserver.jwt.audiences`

Further reading for the AI era: [RAG with PostgreSQL and pgvector](/en/posts/rag-postgresql-pgvector), filtering documents by the user's permissions in SQL before they reach the prompt.

## Useful phrases for interviews

- "Authentication tells us who you are; authorization decides what you can do, and to which data."
- "Our code checks permissions, never role names, so access changes are data changes rather than deploys."
- "A permission says you may read bookings; an ownership check says you may read *this* booking."
- "Putting permissions in the token trades revocation speed for fewer lookups."
- "Sharing a cookie on the parent domain puts every subdomain inside the trust boundary."
- "OAuth is delegation; OpenID Connect adds authentication with the ID token."
- "Every client uses the authorization code flow with PKCE; OAuth 2.1 makes that mandatory."
- "Logout in SSO has to end the IdP session too, ideally with back-channel logout."
- "We return 401 when we don't know who you are and 403 when we do but you lack the permission."
- "Short-lived access tokens keep the revocation window small."
