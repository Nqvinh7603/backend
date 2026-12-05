---
title: "Authorization, SSO and OAuth2: from RBAC to OpenID Connect"
description: "Why checking roles isn't enough and changing an id in the URL leaks other users' data: roles + permissions, ownership checks, ABAC/ReBAC, parent-domain-cookie SSO versus a central IdP + OpenID Connect, OAuth2 versus OIDC, OAuth 2.1 and Spring Security 7; how to review AI-written authorization code."
date: 2026-11-18
area: security
level: senior
access: pro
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

- Authorization asks three questions: who are you, what kind of action may you take, on which object. Missing the third is IDOR.
- Default: code checks permissions (`flights:create`), roles are data changed at runtime; ownership and tenant live in the query.
- Permissions in a JWT stay stale until it expires; keep access tokens to 5–15 minutes and re-check sensitive permissions.
- SSO via a parent-domain cookie trusts every subdomain; the standard approach is a central IdP + OpenID Connect.
- OAuth2 delegates (access token), OIDC authenticates (ID token); every client uses authorization code + PKCE.

**Read on if:** your API accepts ids from clients, or you're about to add SSO.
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

## 1. The problem

A booking API checks `hasAuthority('bookings:read')` and returns `findById(id)`. A customer changes `/bookings/1042` to `/bookings/1043` and scripts through the range: 38,000 bookings leak in one night.

## 2. Key idea

"What may you do" and "on which object" are different questions; a permission only answers the first. **Broken Access Control** is number one in the OWASP Top 10.

| Question | Answered by | Missing it means |
| --- | --- | --- |
| Who are you | authentication: session, JWT, IdP | anyone can call the API |
| What kind of action | a permission (`bookings:read`) | regular users call admin APIs |
| On which object | `owner_id`, `tenant_id` in the query | **IDOR**: change the id, read someone else's data |

### 2.1 Which model?

Pick the simplest model that's enough. For every id from a client, ask "whose is it?" and return **404** so you don't reveal that the object exists.

| Model | Use when | Don't use when |
| --- | --- | --- |
| Pure RBAC (check roles) | internal systems, 2–3 roles, rarely changing | overlapping roles, permission changes need a deploy |
| **Roles + permissions** | the default for most backends | rules depend on attributes or relationships |
| Parent-domain cookie for SSO | two internal apps on one domain | apps on other domains, external users |
| **IdP + OpenID Connect** | three or more apps, MFA, social login, partners | a single app |

### 2.2 How do OAuth2 and OIDC differ?

**OAuth 2.0** is delegation: the **access token** tells the API what the client may do (scope). **OpenID Connect** is authentication: the **ID token** tells the app who the user is. For login, check the ID token; never use an access token as proof of login. Clients with users use **authorization code + PKCE**; implicit and password grants are gone.

## 3. In Java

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

`hasRole('ADMIN')` looks for the authority `ROLE_ADMIN`, not `ADMIN`. Spring Security 7 (Boot 4) only has the lambda-style DSL.

::::deep[Permissions in tokens, multi-tenancy and cookie-based SSO]
| Where permissions live | Gain | Cost |
| --- | --- | --- |
| In the token (`scope` claim) | no DB call | permissions **stale until expiry**; headers over 8 KB hit proxy limits |
| Looked up per request (DB/cache) | near-instant revocation | one more lookup |
| Both | 5–15 minute tokens, sensitive permissions re-checked | more complexity |

- **Roles + permissions**: code says `hasAuthority('flights:create')` and never changes; giving SUPPORT the cancel permission is one `INSERT INTO permission_binding`.
- **Multi-tenancy**: `role_binding` has a `tenant_id`, the token carries the active tenant, every query filters by tenant (Hibernate `@TenantId`). PostgreSQL Row-Level Security adds another layer.
- **SSO via a `Domain=domain.com` cookie**: every subdomain (a blog, an agency landing page, a CNAME pointing at a cancelled service) can read and overwrite the token; one taken-over subdomain is enough to hijack sessions. Adding an app on another domain means starting over.
- **An IdP** (Keycloak, Auth0, Entra ID) holds passwords, MFA and the global session; each app has its own host-only `__Host-` cookie. Logout: back-channel logout (the IdP calls each app server-to-server) is the most reliable.
- **ABAC** (OPA, Cedar) for attribute rules ("the Hanoi branch only edits flights departing HAN"); **ReBAC** (OpenFGA, SpiceDB) for sharing and hierarchy ("sharing a folder lets you see its files").
- **ID tokens** are always JWTs; check `iss`, `aud` (your client id), `exp`, `nonce`. PKCE: the client sends `SHA256(code_verifier)` and later the verifier, so an intercepted code is useless. OAuth 2.1 is still a draft that bundles RFC 9700's best practices.
::::

## 4. Working with AI

**Delegate to AI:** resource server configuration, authority converters, authorization tests covering all four cases.

**Check yourself:**

- [ ] Every endpoint taking an id from the client has an ownership or tenant condition in the query, returning 404.
- [ ] `hasRole` and `hasAuthority` match the converter's prefix convention.
- [ ] Access tokens are short-lived; the API checks `iss` and `aud`, not just the signature.

## 5. Exercises

### Exercise 1: Review "only ADMIN or the booking owner can cancel"

The project's converter maps the `roles` claim to unprefixed authorities (`ADMIN`). Find the bugs, name tests, fix them.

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
- **IDOR**: any customer with `bookings:cancel` can cancel anyone's booking, since `findById(id)` doesn't filter by owner. Fix: `findByIdAndOwnerId(id, userId(jwt))`, returning 404.
- **Prefix**: `hasRole('ADMIN')` looks for `ROLE_ADMIN` but the converter produces `ADMIN`, so real admins always get 403. Fix: `hasAuthority('ADMIN')` or configure the converter to add `ROLE_`.
- An admin cancelling someone else's booking is a separate branch: check admin rights first, write an audit log.
- Tests: A cancels B's booking → 404; an admin cancels any booking → 204; a customer without the scope → 403; no token → 401.
::::

### Exercise 2: Read a revocation incident

An operator leaves at 9:00 and an admin removes their role in the DB at 9:05. The audit log shows the account successfully calling `POST /flights` at 11:40. Access tokens live 24 hours, carry a `scope` claim, and the API only checks the signature and `exp`. Diagnose, act within 15 minutes, fix the root cause.

::::deep[Solution to Exercise 2]
- **Cause:** a token issued before 9:05 still carries `flights:create` and is valid until tomorrow; the API never re-checks permissions.
- **15 minutes:** add the `sub` to a blocklist the resource server checks (without one, rotate the signing key and accept everyone logging in again); revoke refresh tokens and the IdP session; review the audit log from 9:00.
- **Root fix:** 5–15 minute access tokens; re-check current permissions when refreshing; sensitive operations check permissions at the source of truth; the offboarding process calls the IdP's revocation API.
::::

## Summary

- Three questions: who, what, on which object; missing the third is IDOR.
- Code checks permissions; roles are data; ownership lives in the query, returning 404.
- Permissions in tokens go stale until expiry: short tokens, re-check sensitive actions.
- Standard SSO is an IdP + OIDC, not a parent-domain cookie.
- OAuth2 delegates, OIDC authenticates; authorization code + PKCE for every client.

Further reading: [Rotating refresh tokens and permissions in Spring](/en/posts/refresh-token-xoay-vong-va-phan-quyen-spring).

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
