---
title: "Rotating refresh tokens and permission-based authorization in Spring Security"
description: "Spring Boot 4: opaque refresh tokens stored as hashes, rotation with reuse detection, HttpOnly cookies, logout, purging expired tokens; authorization with roles, authorities, permissions, a custom AuthorizationManager and @PreAuthorize."
date: 2026-11-18
area: security
level: senior
access: pro
kind: practice
series: backend-fundamentals
tags: [refresh-token, token-rotation, spring-security, authorization-manager, preauthorize, rbac]
---

> **Spring Security for REST APIs** series: [1. JWT with the resource server](/en/posts/spring-security-rest-jwt-resource-server) · **2. Refresh tokens and authorization**

:::summary
```mermaid
sequenceDiagram
  participant U as User
  participant A as Thief
  participant API
  U->>API: refresh with R1
  API-->>U: R2 (R1 revoked)
  A->>API: refresh with stolen R1
  API-->>A: 401, whole family revoked
  U->>API: refresh with R2
  API-->>U: 401, must log in again
```

- A refresh token is a random 256-bit string, **not a JWT**, and the DB stores only its SHA-256.
- Every refresh revokes the old token and issues a new one in the same `family`. A revoked token reused → revoke **the whole family**.
- Lock the row (`PESSIMISTIC_WRITE`) so two parallel refreshes can't both succeed; `noRollbackFor` so the revocation still commits when returning 401.
- Cookie `HttpOnly; Secure; SameSite=Strict; Path=/api/v1/auth`: JS can't read it, and it only goes to refresh/logout.
- Roles are authorities with a `ROLE_` prefix; permissions are (method, path) pairs in the DB, checked by a custom `AuthorizationManager`.

**Read on if:** you're about to implement refresh tokens for a Spring Boot API.
:::

::::sheet
### Refresh tokens in the database
A refresh token must be **revocable**, so it's a DB row: a random 256-bit string, **not a JWT**. The DB stores only its SHA-256, tagged with a `familyId` per login.

| Field | Purpose |
| --- | --- |
| `tokenHash` | A DB leak doesn't leak tokens |
| `familyId` | Groups tokens from one login |
| `revokedAt`, `expiresAt` | Revocation, expiry |

### Rotation and reuse detection
Each refresh revokes the old token and issues a new one in the same family. A **revoked** token showing up again means it was copied, so revoke the **whole family**.

```mermaid
sequenceDiagram
  participant U as User
  participant A as Thief
  participant API
  U->>API: refresh with R1
  API-->>U: R2, R1 revoked
  A->>API: refresh with stolen R1
  API-->>A: 401, whole family revoked
```

### Three details that decide correctness
The rotation code is short, but missing any of these three breaks it silently.

- **`PESSIMISTIC_WRITE`**: two tabs can't both refresh successfully
- **`noRollbackFor`**: return 401 and still commit the revocation
- Injected `Clock`: tests move time, no `sleep`

### Cookie and logout
The refresh token travels in a cookie with a narrow `Path`; the access token goes in the body. Logout revokes this device's family and clears the cookie with `Max-Age=0`.

```text
Set-Cookie: refresh_token=...; HttpOnly; Secure;
  SameSite=Strict; Path=/api/v1/auth
```

### Roles, authorities and permissions
Spring has only **`GrantedAuthority`** (a string). A role is an authority prefixed `ROLE_`; in the lab a permission is (method, path) in the DB, checked by a custom `AuthorizationManager`.

```mermaid
flowchart TD
  T["Roles in the token"] --> M["AuthorizationManager"]
  M -->|"one JOIN"| P["permission_role"]
  P --> R{"Method + path match?"}
  R -->|"yes"| C["@PreAuthorize, then service"]
  R -->|"no"| F["403"]
```

### Two layers of authorization
URL permissions ask "may this role call this endpoint"; **`@PreAuthorize`** and the service enforce rules URLs can't express, like "you can't delete yourself".

| Who calls `DELETE /users/{id}` | Result |
| --- | --- |
| HR with permission, not ADMIN | 403 |
| ADMIN | 204 |
| ADMIN deleting themself | 400 |

### Remember
- Refresh token: random, stored hashed, rotated on every use.
- Reusing a revoked token → revoke the whole family.
- `hasRole('ADMIN')` checks the authority `ROLE_ADMIN`.
- Integration tests cover 200, 403 and 401.
### Interview points
- Why SHA-256, not BCrypt? → Token is already 256 random bits; lookup must be fast.
- What goes wrong implementing rotation? → No row lock, rollback undoes the revocation.
- Per-request DB permission check in production? → Cache role-to-permission map.
### Common mistakes
- `@ExceptionHandler(Exception.class)` turns `@PreAuthorize`'s 403 into a 500.
- Reading roles after the transaction closed: `LazyInitializationException`.
- A flaky network resends the old token and logs the real user out.
::::

## 1. The problem

The first version stores a 30-day JWT refresh token in `localStorage`, not in the DB: logging out just deletes it on the client. One XSS steals the token, and the attacker keeps refreshing for 30 days with no way to revoke it.

## 2. Key idea

A refresh token is like a **numbered parking ticket**: every time you take the car out you swap it for a new one. Someone returning with an old ticket means it was copied, so the lot cancels the whole chain of tickets.

| Choice | Why |
| --- | --- |
| **Opaque** (a random 256-bit string), not a JWT | only the server reads it; no temptation to "just check the signature, skip the DB" |
| Store **SHA-256**, not BCrypt | the token is already random, unguessable; fast lookup via a `unique` index |
| A **`familyId`** per login | logging out one device revokes one family |
| Cookie `HttpOnly; Secure; SameSite=Strict; Path=/api/v1/auth` | JS can't read it; it's only sent to refresh and logout |

Logout revokes the family and sets the cookie with `Max-Age=0`. Access tokens already issued live out their 15 minutes after logout; cutting them immediately needs a `jti` blocklist.

### 2.1 Permission-based authorization

Spring only has `GrantedAuthority` (a string). A **role** is an authority with the `ROLE_` prefix. A **permission** here is a (method, path pattern) pair in the DB attached to roles, so changing permissions needs no deploy.

| Where the rule lives | Use when | Don't use when |
| --- | --- | --- |
| `AuthorizationManager` on (method, path) | coarse per-endpoint rules changed at runtime | rules that depend on data ("only the order's owner") |
| `@PreAuthorize` | close to the business logic, can read parameters (`#id`) | permissions that change often |
| A role → permission cache (Caffeine, Redis) | high load; evict when permissions change | putting permissions in the JWT: old permissions live until expiry |

## 3. In Java

```java
@Transactional(noRollbackFor = InvalidRefreshTokenException.class)   // family revocation commits even on 401
public Rotated rotate(String rawToken) {
    Instant now = clock.instant();
    RefreshToken current = tokens.findByTokenHash(sha256(rawToken))   // @Lock(PESSIMISTIC_WRITE): FOR UPDATE
            .orElseThrow(() -> new InvalidRefreshTokenException("unknown refresh token"));
    if (current.isRevoked()) {                                        // an old token reused: stolen
        tokens.revokeFamily(current.getFamilyId(), now);
        throw new InvalidRefreshTokenException("refresh token reuse detected");
    }
    if (!current.getExpiresAt().isAfter(now)) throw new InvalidRefreshTokenException("expired");
    current.revoke(now);
    User user = current.getUser();
    String next = issueInFamily(user, current.getFamilyId());
    var roles = user.getRoles().stream().map(Role::getName).sorted().toList();  // read INSIDE the transaction
    return new Rotated(user.getEmail(), roles, next);                // a plain record, not an entity
}
```

Reading roles after the transaction closes gives a `LazyInitializationException`; don't fix it with open-in-view or `EAGER`.

::::deep[AuthorizationManager, many-to-many and the cleanup job]
- `AuthorizationManager#authorize` (Spring Security 7; `check` was removed) loads the permissions of the token's roles with **one** JOIN: `select distinct p from Role r join r.permissions p where r.name in :roleNames`, then matches the request with `PathPatternParser` (`/api/v1/users/{id}` matches `/api/v1/users/42`). Wire it in with `.requestMatchers("/api/v1/**").access(permissionCheck)`.
- **Many-to-many Role–Permission**: use a `Set`, not a `List` (a bag makes Hibernate delete every join row and reinsert); no `CascadeType.REMOVE` (deleting a role mustn't delete shared permissions). `PUT /roles/{id}` replaces the whole list rather than appending.
- **A grace period** of a few seconds that returns the very next token reduces real users getting kicked out when a refresh response is lost; in exchange a quick thief also gets through. SPAs should allow only one refresh request at a time.
- **Purging expired tokens**: a nightly `@Scheduled` single `DELETE ... WHERE expires_at < :now`; ShedLock with multiple instances; batched deletes for large tables.
- **A frontend on another site** (a different eTLD+1) won't get the cookie with `SameSite=Strict`; you need `None` + a CSRF token or an `Origin` check.
::::

## 4. Working with AI

**Delegate to AI:** the refresh-token entity and repository, refresh/logout endpoints, integration tests covering reuse and concurrency.

**Check yourself:**

- [ ] The refresh token is a random string; the DB stores a hash, not the token.
- [ ] `findByTokenHash` has `@Lock(PESSIMISTIC_WRITE)`; `rotate` has `noRollbackFor`.
- [ ] Reusing a revoked token revokes the whole family.
- [ ] The cookie is `HttpOnly`, `Secure`, `SameSite`, with a narrow `Path`; refresh errors clear it.
- [ ] A dedicated `AccessDeniedException` handler keeps 403s from becoming 500s.

## 5. Exercises

### Exercise 1: Review a `rotate` that "detects reuse"

AI wrote `rotate` with a plain `@Transactional`, an unlocked `findByTokenHash`, and the note "reusing an old token revokes the whole family". Manual testing: reusing the old token correctly gives 401, but the new token **still** works afterwards. Also, two tabs refreshing together both get new tokens. Why? Name tests.

::::deep[Solution to Exercise 1]
- **The revocation doesn't commit:** `InvalidRefreshTokenException` is a `RuntimeException`, so `@Transactional` rolls back the family-revoking `UPDATE`. Fix: `noRollbackFor = InvalidRefreshTokenException.class`.
- **Both tabs win:** without a row lock both read the unrevoked token. Fix: `@Lock(PESSIMISTIC_WRITE)`; the second request waits, then sees the token revoked.
- **Tests:** (1) refresh R1 → R2; refresh R1 again → 401; refresh R2 → 401. (2) two threads refreshing R1 via a `CountDownLatch` on a real DB: exactly one succeeds.
::::

### Exercise 2: Read a mass-logout incident

After turning on rotation, 3% of mobile users get logged out every day, mostly in weak-signal areas. Logs show `Refresh token reuse detected` for those very users, two requests 1–2 seconds apart from the same IP. Diagnose and propose a fix.

::::deep[Solution to Exercise 2]
- **Diagnosis:** the client sends a refresh, the server rotates, but the response is lost; the client retries with the old token, the server sees reuse and revokes the family. Not an attack: same IP, 1–2 seconds apart.
- **Proposal:** a grace period of a few seconds: a token just revoked by rotation and reused within that window returns the very next token (store `replaced_by`) without revoking the family. Clients allow only one refresh at a time.
- **Trade-off:** a thief using the token within those seconds also gets through; financial systems may stay strict and accept the logouts.
::::

## Summary

- A refresh token is a random string, stored as SHA-256, tied to a family per login.
- Rotate on every refresh; reusing an old token revokes the whole family.
- Lock the row when rotating; `noRollbackFor` so the revocation commits.
- Cookie `HttpOnly; Secure; SameSite=Strict` with a narrow `Path`.
- Roles carry the `ROLE_` prefix; (method, path) permissions in the DB change without a deploy.

Further reading: [RBAC, SSO and OAuth2](/en/posts/phan-quyen-rbac-sso-va-oauth2).

## Useful phrases for interviews

- "With rotation, every refresh token can be used exactly once."
- "Reuse detection revokes the whole family when an old token comes back."
- "The refresh token is opaque and we only store its SHA-256 hash."
- "A row lock serializes two parallel refreshes with the same token."
- "We use noRollbackFor so the family revocation commits even though we answer 401."
- "The cookie is HttpOnly, Secure, SameSite Strict and scoped to the auth path."
- "A role is just an authority with the ROLE_ prefix."
- "URL permissions decide who may call an endpoint; method security and the service handle rules that need data."
- "We evict the permission cache whenever a role changes."
- "Only the owning side of a many-to-many writes the join table."
