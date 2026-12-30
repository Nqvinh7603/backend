---
title: "Rotating refresh tokens and permission-based authorization in Spring Security"
description: "A thief holds An's refresh token and can use it for 30 days without anyone noticing. How to store, rotate and revoke refresh tokens in Spring Boot 4, and then permissions: why HR may delete users and still gets a 403."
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
Make the refresh token a random string, keep only its hash in the database, and exchange it for a new one every time it is used. If a token that was already exchanged comes back, someone copied it, so revoke the whole chain. For permissions, keep the rules that change often in the database by method and path, and leave rules about the business in `@PreAuthorize` or the service.
:::

::::sheet
### Storing refresh tokens in the database
A refresh token must be revocable, so it is a random 256-bit string in the database rather than a JWT. The table stores only its SHA-256 hash and `familyId`.

| Field | Purpose |
| --- | --- |
| `tokenHash` | A leaked database doesn't leak tokens |
| `familyId` | Groups the tokens from one login |
| `revokedAt`, `expiresAt` | Revocation and expiry times |

### Refresh token rotation and reuse detection
Each refresh revokes the old token and issues a new one in the same **family**. If a revoked token shows up again, it was probably copied, so revoke the family.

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

### Row lock, noRollbackFor and Clock when rotating tokens
If either of the first two is missing, the code runs but behaves wrongly.

- `PESSIMISTIC_WRITE` locks the row so two tabs can't both refresh
- `noRollbackFor` keeps the family revocation when the answer is 401
- An injected `Clock` lets tests move time without `sleep`

### HttpOnly cookie for the refresh token and logout
The refresh token travels in a cookie with a narrow `Path`, the access token in the body. Logout revokes the device's family and clears the cookie with `Max-Age=0`.

```text
Set-Cookie: refresh_token=...; HttpOnly; Secure;
  SameSite=Strict; Path=/api/v1/auth
```

### Roles, authorities and permissions in Spring Security
Spring Security only checks the **`GrantedAuthority`** string. A role is an authority with the `ROLE_` prefix. In the lab a permission is a method and path in the database, checked by a custom `AuthorizationManager`.

```mermaid
flowchart TD
  T["Roles in the token"] --> M["AuthorizationManager"]
  M -->|"one JOIN"| P["permission_role"]
  P --> R{"Method + path match?"}
  R -->|"yes"| C["@PreAuthorize, then service"]
  R -->|"no"| F["403"]
```

### Authorization by URL and by @PreAuthorize
The URL layer checks whether a role may call an endpoint. **`@PreAuthorize`** and the service hold rules a URL can't express, such as no self-deletion.

| Who calls `DELETE /users/{id}` | Result |
| --- | --- |
| HR with permission, not ADMIN | 403 |
| ADMIN | 204 |
| ADMIN deleting themself | 400 |

### Remember
- A refresh token is random, stored hashed and replaced on every use.
- If a revoked token is reused, revoke the whole family.
- `hasRole('ADMIN')` checks the authority `ROLE_ADMIN`.
- Integration tests should cover 200, 403 and 401.
### Interview points
- Why SHA-256 instead of BCrypt? → The token can't be guessed, and lookup must be fast.
- What goes wrong when implementing rotation? → No row lock, or a rollback undoes the revocation.
- How do you check permissions under heavy load? → Cache them per role.
### Common mistakes
- `@ExceptionHandler(Exception.class)` turns `@PreAuthorize`'s 403 into a 500.
- Reading roles after the transaction closed, causing `LazyInitializationException`.
- A weak network makes the client resend the old token, and the real user is logged out.
::::

At nine in the morning, An's app exchanges refresh token R1 for a new access token. At half past nine someone else exchanges R1 too, having copied it through an XSS bug. If R1 is a 30-day JWT the server never recorded, that person can use it all month, even if An logs out. If the server remembers each token and allows one exchange only:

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

R1 showing up after it was exchanged means two people hold it. The server can't tell which one is An, so it cancels the whole chain, and An has to log in again once.

## Storing the refresh token hash in the database

**A refresh token only needs to be a random 256-bit string, and the database stores only its SHA-256.**

| Choice | Reason |
| --- | --- |
| A random string instead of a JWT | A JWT tempts later developers to check only the signature and drop the database lookup |
| Store the hash | A leaked database doesn't leak tokens |
| SHA-256 instead of BCrypt | 256 random bits can't be guessed, so use a fast function that still allows an index lookup |
| A `family_id` per login, carried by every token exchanged later | Logging out on the phone doesn't log out the computer |

## Rotating the refresh token in one transaction

**The exchange must lock the row, and revoking the family must be committed even though the request returns 401.**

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

- `noRollbackFor` and the row lock are what people forget most. Without them the code still runs and looks fine by hand, see Exercise 1.
- Roles are read inside the transaction and put in a record. Return the `User` entity instead and signing the token hits `LazyInitializationException`. Don't fix that with open-in-view or `EAGER`.
- Run a nightly job to `DELETE` expired tokens.

The row lock has a downside: when two tabs exchange R1, the second waits, finds R1 revoked, and An is logged out for nothing. The frontend should run only one refresh request at a time. A weak network causes something similar, see exercise 2.

## Sending the refresh token in an HttpOnly cookie, and logout

**Send the refresh token in a cookie with `HttpOnly; Secure; SameSite=Strict; Path=/api/v1/auth` so JavaScript can't read it.**

| Situation | What to do |
| --- | --- |
| Normal requests | Because of `Path`, the cookie only goes to endpoints under `/api/v1/auth`, such as refresh and logout |
| The frontend is on a completely different domain | `Strict` stops the cookie, so switch to `None` and add a CSRF token |
| Logout | Revoke the whole family and return the cookie with `Max-Age=0` |

An access token already issued lives out its 15 minutes. Most systems can accept that. To cut it off at once, add a blocklist by `jti`.

## @PreAuthorize returns 403 even when the role has permission

**URL permissions and `@PreAuthorize` are two separate checks. A request has to pass both.**

In the lab, the HR role may `DELETE /api/v1/users/{id}` according to a database table, yet it still gets 403 because the method inside has `@PreAuthorize("hasRole('ADMIN')")`. `hasRole('ADMIN')` looks for the authority string `ROLE_ADMIN`.

| Layer | Checks | Rules to keep here |
| --- | --- | --- |
| `AuthorizationManager` reading the table | May this role call this endpoint | Rules that change often, with no deploy needed |
| `@PreAuthorize` or the service | What a URL can't express, like an admin not deleting their own account | Business rules |

- Under high load, cache permissions by role and clear the cache on edits. Don't put the whole permission list in the JWT, because a removed permission stays valid until the token expires.
- If the app has `@ExceptionHandler(Exception.class)`, add a handler for `AccessDeniedException`, or the 403 from `@PreAuthorize` turns into a 500.

## Exercises

### Exercise 1: Find the bugs in a rotate method that detects reuse

The AI writes `rotate` with a plain `@Transactional`, a `findByTokenHash` without a lock, and the note "reusing an old token revokes the whole family". You try it by hand: the old token gets a 401 as promised, but afterwards the new token **still** works. With two tabs refreshing at once, both receive a new token. Why, and which tests would catch it?

::::deep[Solution to Exercise 1]
`InvalidRefreshTokenException` is a `RuntimeException`, so `@Transactional` rolls back and the `UPDATE` that revoked the family goes with it. The caller gets a 401 but nothing in the database has been revoked. Add `noRollbackFor = InvalidRefreshTokenException.class`.

Both tabs win because nobody locks the row, so both read a token that isn't revoked yet. Add `@Lock(PESSIMISTIC_WRITE)`; the later request has to wait and then sees the token is revoked.

First test: refresh R1 and get R2, refresh R1 again and get 401, then refresh R2 and get 401 as well. Second test: two threads refresh R1 through a `CountDownLatch` against a real database, and exactly one succeeds.
::::

### Exercise 2: Mobile users are logged out on weak networks

Since rotation was turned on, 3% of mobile users are logged out every day, mostly in areas with weak signal. The log has `Refresh token reuse detected` for those same users, with two requests 1 to 2 seconds apart from the same IP. What is going on, and what do you suggest?

::::deep[Solution to Exercise 2]
The client sends a refresh, the server rotates, and the response is lost on the way. The client retries with the old token, and the server takes it for reuse and revokes the family. The same IP and a gap of 1 to 2 seconds don't look like a thief.

Add a grace period of a few seconds: if a token that was just rotated comes back within it, return the same next token (kept in a `replaced_by` column) and leave the family alone. On the client, allow only one refresh request at a time.

The price is that a thief who uses the token in those few seconds gets through as well. A financial system may prefer to stay strict and accept that users sometimes have to log in again.
::::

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
