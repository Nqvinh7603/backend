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

At nine in the morning, An's app exchanges refresh token R1 for a new access token, as it does every 15 minutes. At half past nine someone else tries to exchange R1 too. They copied it just before nine, through an XSS bug.

If R1 is a 30-day JWT and the server never wrote it down, nothing looks wrong. The signature is good, it hasn't expired, so the server issues a new token and will keep doing so for a month. If An logs out, that only deletes the copy on An's machine. But if the server remembers what it issued, and each token can be exchanged only once, it goes like this:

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

R1 was already exchanged and it showed up again, so two people are holding it. The server can't tell which one is An, so it cancels the whole chain. An has to log in once more, and the thief has lost the way in.

## What the refresh_token table holds

Only the server ever reads a refresh token, so a random 256-bit string is enough. Using a JWT here tempts the next developer to think "the signature is fine, we're done" and drop the database lookup.

The table stores only the SHA-256 of that string, so a leaked database doesn't leak tokens. Passwords need BCrypt because people choose guessable ones. Nobody can guess 256 random bits, so a fast hash is fine and lets you look it up through an index. Each login creates a `family_id`, and every token exchanged after that carries the same one. That way, logging out on the phone doesn't throw the laptop out.

## Exchange the token in one transaction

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

The two things people leave out most often are in the first two comments, `noRollbackFor` and the row lock. Without them the code still runs and looks fine when you try it by hand. Exercise 1 at the end is exactly that situation, and you get to work out what breaks.

The roles are read inside the transaction and put into a record. If you return the `User` entity itself, the code that signs the token runs into a `LazyInitializationException`. Don't cure that with open-in-view or `EAGER`.

The row lock has a downside. When two tabs exchange R1 at once, the second one waits, then finds R1 already revoked, and An is logged out for nothing. So the frontend should allow only one refresh request at a time. A weak connection causes something similar, see exercise 2.

Expired tokens just stay in the table, so add a nightly job that `DELETE`s them.

## The cookie goes to two places only

The refresh token reaches the browser in a cookie with `HttpOnly; Secure; SameSite=Strict; Path=/api/v1/auth`. JavaScript can't read it, and thanks to `Path` the browser only sends it to refresh and logout. If the frontend is on a different site altogether, `Strict` keeps the cookie from being sent, so you need `None` plus a CSRF token.

On logout, revoke the family and return the cookie with `Max-Age=0`. An access token that is already out lives through the rest of its 15 minutes. Most systems can accept that. If you need to cut it off at once, add a blocklist by `jti`.

## HR may delete, and still gets a 403

Once there is a token, the next question is what this person may do. Spring Security only knows one thing, a string called `GrantedAuthority`. A role is the same string with `ROLE_` in front, so `hasRole('ADMIN')` looks for `ROLE_ADMIN`.

In the lab behind this post, permissions are stored in the database as a method and a path. For example, the HR role may call `DELETE /api/v1/users/{id}`. A custom `AuthorizationManager` looks at that table on every request, so permissions can change without a deploy. And yet HR gets a 403 when deleting a user, because the method inside has `@PreAuthorize("hasRole('ADMIN')")`.

The two layers answer different questions. The outer one asks whether this role may call this endpoint. The inner one holds rules a URL can't express, such as admins not being allowed to delete themselves. I keep rules that change often in the table, and business rules in `@PreAuthorize` or the service, with a note so the next person doesn't have to search in two places.

Under heavy load, cache permissions per role and clear the cache when someone edits them. Don't put the whole list into the JWT, because a permission you removed would keep working until the token expires.

If the app has an `@ExceptionHandler(Exception.class)`, add a separate handler for `AccessDeniedException`. Without it, the 403 from `@PreAuthorize` turns into a 500.

## Exercises

### Exercise 1: Review a `rotate` that "detects reuse"

The AI writes `rotate` with a plain `@Transactional`, a `findByTokenHash` without a lock, and the note "reusing an old token revokes the whole family". You try it by hand: the old token gets a 401 as promised, but afterwards the new token **still** works. With two tabs refreshing at once, both receive a new token. Why, and which tests would catch it?

::::deep[Solution to Exercise 1]
`InvalidRefreshTokenException` is a `RuntimeException`, so `@Transactional` rolls back and the `UPDATE` that revoked the family goes with it. The caller gets a 401 but nothing in the database has been revoked. Add `noRollbackFor = InvalidRefreshTokenException.class`.

Both tabs win because nobody locks the row, so both read a token that isn't revoked yet. Add `@Lock(PESSIMISTIC_WRITE)`; the later request has to wait and then sees the token is revoked.

First test: refresh R1 and get R2, refresh R1 again and get 401, then refresh R2 and get 401 as well. Second test: two threads refresh R1 through a `CountDownLatch` against a real database, and exactly one succeeds.
::::

### Exercise 2: Real users get kicked out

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
