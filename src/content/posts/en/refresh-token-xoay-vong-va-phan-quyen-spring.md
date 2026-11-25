---
title: "Rotating refresh tokens and permission-based authorization in Spring Security"
description: "Spring Boot 4: opaque refresh tokens stored as hashes, rotation with reuse detection, HttpOnly cookies, logout, purging expired tokens; authorization with roles, authorities, permissions, a custom AuthorizationManager and @PreAuthorize."
date: 2026-11-18
area: security
level: senior
kind: practice
series: backend-fundamentals
tags: [refresh-token, token-rotation, spring-security, authorization-manager, preauthorize, rbac]
---

> **Spring Security for REST APIs** series: [1. JWT with the resource server](/en/posts/spring-security-rest-jwt-resource-server) · **2. Refresh tokens and authorization**

With a 15-minute access token, users need a way to get a new one without logging in again, and a real way to log out. This post implements rotating refresh tokens on Spring Boot 4, then permission-based authorization stored in the DB. Theory lives in [the authentication post](/en/posts/xac-thuc-session-cookie-va-jwt) and [the authorization post](/en/posts/phan-quyen-rbac-sso-va-oauth2); here is code whose tests were run.

:::summary
- A refresh token is a 256-bit random string, **not a JWT**, and the DB stores only its SHA-256.
- Each refresh: revoke the old token, issue a new one in the same `family`. A revoked token presented again → revoke the **whole family**.
- A row lock (`PESSIMISTIC_WRITE`) stops two parallel refreshes from both succeeding; `noRollbackFor` keeps the revocation committed while answering 401.
- Cookie `HttpOnly; Secure; SameSite=Strict; Path=/api/v1/auth`: JS can't read it, and it only goes to refresh/logout.
- A role is an authority prefixed with `ROLE_`; a permission is (method, path) in the DB, checked by a custom `AuthorizationManager`.
- #1 trap: an `@ExceptionHandler(Exception.class)` turns a `@PreAuthorize` 403 into a 500.

**Picture it:** a refresh token is like a numbered parking ticket: every time you take the car out you get a new ticket. Someone showing up with an old ticket means it was copied, so the garage cancels the whole chain of tickets.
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

## 1. Designing the refresh token in the database

**Key idea:** a refresh token must be revocable, so it is a DB record: store a hash, and attach a `familyId` per login.

```java
@Entity
@Table(name = "refresh_tokens", indexes = @Index(name = "ix_refresh_family", columnList = "family_id"))
public class RefreshToken {
    @Id @GeneratedValue(strategy = GenerationType.IDENTITY) private Long id;
    /** SHA-256 of the raw token: a DB leak must not hand out valid tokens. */
    @Column(name = "token_hash", nullable = false, unique = true, length = 64) private String tokenHash;
    /** All tokens produced by rotation from one login share a family. */
    @Column(name = "family_id", nullable = false, length = 36) private String familyId;
    @ManyToOne(fetch = FetchType.LAZY, optional = false) @JoinColumn(name = "user_id") private User user;
    @Column(nullable = false) private Instant expiresAt;
    private Instant revokedAt;
    // ...
}
```

| Choice | Why |
| --- | --- |
| Opaque, not a JWT | Only the server reads it, no claims needed |
| SHA-256, not BCrypt | A random token can't be guessed; fast lookup through a `unique` index |
| `familyId` | One session on one device |

:::pitfall[Refresh-token theory and code often disagree]{level=mid}
Theory says "random string, 7–30 days", then code sets a cookie `refresh_token=<jwt>` and stores the raw token. Pick one contract: a random string, stored as a **hash**, the cookie using the configured TTL.
:::

::::deep[Why opaque, and one TTL contract]
- A random string is shorter than a JWT, reveals nothing, and removes the temptation to "just verify the signature and skip the DB".
- The token already has 256 random bits and can't be guessed like a password, so a fast hash (SHA-256) is enough.
- Logging out one device revokes one family.
- A mismatch example: cookie `Max-Age=259200` (3 days) while the theory says 7–30 days stored in the DB. The right contract: TTL in `app.jwt.refresh-ttl=7d`.
::::

## 2. Rotation with reuse detection

**Key idea:** a **revoked** token showing up again means two parties hold the same token: revoke the whole family, answer 401.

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

```java
@Transactional(noRollbackFor = InvalidRefreshTokenException.class)
public Rotated rotate(String rawToken) {
    Instant now = clock.instant();
    RefreshToken current = tokens.findByTokenHash(sha256(rawToken))   // SELECT ... FOR UPDATE
            .orElseThrow(() -> new InvalidRefreshTokenException("unknown refresh token"));
    if (current.isRevoked()) {
        int n = tokens.revokeFamily(current.getFamilyId(), now);
        log.warn("Refresh token reuse detected, family={} revoked={} user={}",
                current.getFamilyId(), n, current.getUser().getId());
        throw new InvalidRefreshTokenException("refresh token reuse detected");
    }
    if (!current.getExpiresAt().isAfter(now)) throw new InvalidRefreshTokenException("refresh token expired");
    current.revoke(now);
    User user = current.getUser();
    String next = issueInFamily(user, current.getFamilyId());
    var roles = user.getRoles().stream().map(r -> r.getName()).sorted().toList();
    return new Rotated(user.getEmail(), roles, next);
}
```

| Detail | Without it |
| --- | --- |
| `@Lock(PESSIMISTIC_WRITE)` on `findByTokenHash` | Two tabs refreshing at once both get a new token and the family forks; with the lock the second request waits, then sees the token revoked |
| `noRollbackFor` | `@Transactional` rolls back on a `RuntimeException`, which would **undo** the family revocation `UPDATE` |
| An injected `Clock` | Tests need `Thread.sleep` instead of moving time |

:::tradeoff[Reuse detection versus kicking out real users]{level=senior}
A refresh response gets lost, the client retries with the old token → the whole family is revoked. Mitigate with a **grace period** of a few seconds returning the same successor; the price is that a fast thief gets through too.
:::

::::deep[Grace period and one refresh in flight]
- Flaky network: the client sends a refresh, the server rotates, the response is lost, the client retries with the old token; the user must log in again.
- Also: an SPA that allows only one refresh in flight.
- Financial systems usually choose strict; content apps choose forgiving.
::::

## 3. Cookie, refresh endpoint and logout

**Key idea:** the refresh token travels in an `HttpOnly` cookie with a narrow `Path`; logout revokes the family and clears the cookie with `Max-Age=0`.

```java
private static ResponseCookie cookie(String value, long maxAgeSeconds) {
    return ResponseCookie.from("refresh_token", value)
            .httpOnly(true).secure(true).sameSite("Strict")
            .path("/api/v1/auth")      // browser sends it only to refresh/logout, not to every API call
            .maxAge(maxAgeSeconds).build();
}

@PostMapping("/refresh")
public ResponseEntity<ApiResponse<TokenResponse>> refresh(
        @CookieValue(name = COOKIE, required = false) String cookie) {
    if (cookie == null) throw new InvalidRefreshTokenException("missing refresh token");
    RefreshTokenService.Rotated r = refreshTokens.rotate(cookie);
    // roles re-read from DB on every refresh: a role change applies within one access-token lifetime
    return withTokens(jwtService.issueAccessToken(r.email(), r.roles()), r.rawToken());
}

@PostMapping("/logout")
public ResponseEntity<Void> logout(@CookieValue(name = COOKIE, required = false) String cookie) {
    if (cookie != null) refreshTokens.revoke(cookie);
    return ResponseEntity.noContent().header(HttpHeaders.SET_COOKIE, cookie("", 0).toString()).build();
}
```

- `SameSite=Strict` plus a narrow `Path` replaces a CSRF token for the cookie-based endpoint.
- The `InvalidRefreshTokenException` handler returns 401 **and** clears the cookie, so the client doesn't loop forever.

:::pitfall[LazyInitializationException when reading roles after the transaction closed]{level=mid}
The controller called `r.user().getRoles()` after the transaction closed: the refresh test returned **500**. Fix: read email and roles **inside** the transaction and return a plain data record; don't re-enable open-in-view or use `FetchType.EAGER`.
:::

::::deep[Cross-site frontend, cutting access tokens, why lazy loading fails]
- If the frontend lives on an entirely different site (different eTLD+1), `Strict` won't send the cookie; then you need `None` + a CSRF token or an `Origin` check.
- An already issued access token lives out its 15 minutes after logout. To cut it immediately: a `jti` denylist or a per-user "token version" ([ways to revoke JWTs](/en/posts/xac-thuc-session-cookie-va-jwt)).
- The lab's first version returned `Rotated(User user, String token)`; the full error: `LazyInitializationException: Could not initialize proxy [User#3] - no session`.
- Why the lazy error: `current.getUser()` is a lazy proxy; the transaction (and the Hibernate session) closes when `rotate()` returns; with `spring.jpa.open-in-view=false` the controller has no session. More: [JPA persistence context and N+1](/en/posts/jpa-persistence-context-va-n-plus-1).
::::

## 4. Purging expired tokens

**Key idea:** a nightly job deletes expired tokens with one `DELETE`; with several instances, lock so only one runs it.

```java
@Scheduled(cron = "0 0 2 * * *")   // 02:00 in the server's time zone
@Transactional
public void purgeExpired() {
    int deleted = tokens.deleteExpiredBefore(clock.instant());
    log.info("Purged {} expired refresh tokens", deleted);
}
```

::::deep[Running the purge job safely]
It needs `@EnableScheduling` on the application class. A senior adds: ShedLock (or a DB lock) for multiple instances, an explicit `zone` on the cron, and batched deletes on a large table to avoid long locks. See [cron jobs](/en/posts/cron-job) and [deleting old data safely](/en/posts/xoa-du-lieu-cu-an-toan).
::::

## 5. Roles, authorities and permissions in Spring

**Key idea:** Spring has only `GrantedAuthority` (a string); a role is an authority prefixed with `ROLE_`, a permission is an authority you name yourself or a (method, path) rule in the DB.

| You write | Spring stores / compares |
| --- | --- |
| `.roles("ADMIN")` | authority `ROLE_ADMIN` |
| `hasRole('ADMIN')` | compares with `ROLE_ADMIN` |
| `.authorities("CREATE_USER")` | authority `CREATE_USER` |
| `hasAuthority('CREATE_USER')` | exact string match |

| Where rules go | Traits |
| --- | --- |
| URL rules in `authorizeHttpRequests` | Coarse, centralised, run before the controller |
| `@EnableMethodSecurity` + `@PreAuthorize` | Close to the business, can read parameters (`#id`), runs in the bean's proxy |

:::pitfall[The "Authority = standing, Permission = action" paragraph is misleading]{level=mid}
In Spring a **role** is the group (ADMIN, MANAGER); authority is the general concept covering `ROLE_ADMIN`, `CREATE_USER` and even `FACTOR_PASSWORD`.
:::

## 6. DB permissions with a custom AuthorizationManager

**Key idea:** a permission is (method, path pattern) attached to roles through `permission_role`; an `AuthorizationManager` loads the token's roles' permissions with **one** JOIN and matches the request.

```java
@Override
public AuthorizationResult authorize(Supplier<? extends Authentication> authentication,
                                     RequestAuthorizationContext ctx) {
    Authentication auth = authentication.get();
    if (auth == null || !auth.isAuthenticated()) return new AuthorizationDecision(false);
    List<String> roleNames = auth.getAuthorities().stream()
            .map(GrantedAuthority::getAuthority)
            .filter(a -> a.startsWith("ROLE_")).map(a -> a.substring(5)).toList();
    if (roleNames.isEmpty()) return new AuthorizationDecision(false);

    String method = ctx.getRequest().getMethod();
    PathContainer path = PathContainer.parsePath(ctx.getRequest().getRequestURI());
    boolean granted = permissions.findByRoleNames(roleNames).stream()
            .anyMatch(p -> p.getMethod().equalsIgnoreCase(method)
                    && PathPatternParser.defaultInstance.parse(p.getApiPath()).matches(path));
    return new AuthorizationDecision(granted);
}
```

```java
@Query("select distinct p from Role r join r.permissions p where r.name in :roleNames")
List<Permission> findByRoleNames(Collection<String> roleNames);
```

- **Path patterns, not string equality**: `/api/v1/users/{id}` matches `/api/v1/users/42` via `PathPatternParser`.
- Wiring into the chain: `.requestMatchers("/api/v1/**").access(permissionCheck)`.

:::tradeoff[A DB lookup per request or a permission cache]{level=senior}
A per-request lookup is correct the moment permissions change, but adds a round-trip to **every** API call. Cache role → permissions (Caffeine, Redis) and **evict when permissions change**; don't put permissions into the JWT.
:::

::::deep[Role–Permission many-to-many: full replacement, Set and the owning side]
`PUT /roles/{id}` takes `permissionIds` and **replaces** the whole list (not additive):

```java
@Transactional
public Role replacePermissions(Long roleId, Set<Long> permissionIds) {
    Role role = roles.findWithPermissionsById(roleId)
            .orElseThrow(() -> new ResourceNotFoundException("Role", "id", roleId));
    role.replacePermissions(loadAll(permissionIds));   // clear() then addAll()
    return role;                                        // dirty checking flushes the diff at commit
}

Set<Permission> loadAll(Set<Long> ids) {
    List<Permission> found = permissions.findAllById(ids);
    if (found.size() != ids.size()) {                  // findAllById silently skips unknown ids
        // ... throw ResourceNotFoundException with the first missing id
    }
    return new HashSet<>(found);
}
```

- **`Set`, not `List`**: with an unordered `List` (a bag), Hibernate deletes all of the role's join rows and re-inserts them when you remove one element.
- **No `CascadeType.REMOVE`** on `@ManyToMany`: deleting a role must never delete shared permissions.
- The **owning side** is the one with `@JoinTable`. Deleting from the owning side makes Hibernate delete the join rows first. You often hear "DELETE role → JPA clears the join table (cascade)": true only because `Role` owns `permission_role`, and it isn't cascade. For `user_role`, owned by `User`, deleting an assigned `Role` **fails with a foreign key violation**, unless you first remove the role from its users or refuse to delete roles in use.
- The lab's `@DataJpaTest` asserts that after a replacement the old permission still exists, only the link is gone; it calls `em.flush(); em.clear()` to test real SQL, not just the first-level cache.
- Matching works the way Spring MVC maps controllers. A permission change is a data change, no redeploy, effective immediately.
- A cache adds a delay between editing permissions and the change taking effect. Permissions in the JWT: tokens bloat and stale permissions live until expiry. Redis is for many instances.
- The lab hits the DB with one indexed JOIN; a cache only matters under high load. Eviction can be event-driven or a short TTL, but it adds one more failure source.
::::

## 7. Two layers: URL permission and @PreAuthorize

**Key idea:** the URL permission answers "may this role call this endpoint"; `@PreAuthorize` and the service handle rules the URL can't express.

```java
@DeleteMapping("/{id}")
@PreAuthorize("hasRole('ADMIN')")
public ResponseEntity<Void> delete(@PathVariable Long id, Authentication auth) {
    userService.delete(id, auth.getName());   // the service refuses self-deletion
    return ResponseEntity.noContent().build();
}
```

Rules that need data ("only users of the same company", "never delete SUPER_ADMIN") belong in the service; AI-generated code tends to miss them.

:::pitfall[A catch-all handler turns 403 into 500]{level=senior}
The `AccessDeniedException` from `@PreAuthorize` is thrown **inside** the controller, so it lands in `@ExceptionHandler(Exception.class)` → 500. Fix: a dedicated handler that re-throws so `ExceptionTranslationFilter` answers 403.
:::

```java
@ExceptionHandler(org.springframework.security.access.AccessDeniedException.class)
void accessDenied(org.springframework.security.access.AccessDeniedException ex) {
    throw ex;   // let security answer 403 instead of falling into the catch-all 500
}
```

::::deep[Three DELETE outcomes and the 403-to-500 bug]
- The lab requires all three layers for `DELETE /users/{id}`: role HR has the `DELETE /api/v1/users/{id}` permission but isn't ADMIN → passes the filter, blocked by `@PreAuthorize` → 403; ADMIN → 204; ADMIN deleting themselves → 400 from the business rule in the service.
- `@RestControllerAdvice` sees `AccessDeniedException` because it is thrown inside the controller call; the catch-all returns 500 "Unexpected error". The lab tried removing the dedicated handler: the test expected 403 and got 500.
- Re-throw so `ExceptionTranslationFilter` answers 403 through the `AccessDeniedHandler`, or return a 403 ProblemDetail yourself. A test for the forbidden case exposes this class of bug immediately.
::::

## 8. Tests: proving the flow works

**Key idea:** integration tests run the real filter chain (`@SpringBootTest` + MockMvc, a `TestDataFactory` creating users with exactly the permissions needed): 200 with permission, 403 without, 401 on a replayed token.

```java
@Test
void reusingARotatedTokenRevokesTheWholeFamily() throws Exception {
    String first = login();
    String second = mvc.perform(post("/api/v1/auth/refresh").cookie(new Cookie("refresh_token", first)))
            .andReturn().getResponse().getCookie("refresh_token").getValue();

    mvc.perform(post("/api/v1/auth/refresh").cookie(new Cookie("refresh_token", first)))   // thief replays
       .andExpect(status().isUnauthorized())
       .andExpect(jsonPath("$.detail").value("refresh token reuse detected"));

    mvc.perform(post("/api/v1/auth/refresh").cookie(new Cookie("refresh_token", second)))  // newest token dies too
       .andExpect(status().isUnauthorized());
    assertThat(tokens.findAll()).allMatch(RefreshToken::isRevoked);
}
```

Results (JDK 21, Spring Boot 4.0.3, H2): `mvn test` ran 29 tests, 28 passed, 1 skipped (Testcontainers; Docker couldn't run on this machine).

::::deep[The other tests: 403 and 200, logout]
```java
@Test
void roleWithoutPermissionIs403() throws Exception {
    User viewer = data.user("viewer@example.dev", "secret-pass-1", "VIEWER");   // role with no permission
    mvc.perform(get("/api/v1/users/" + admin.getId())
            .header("Authorization", "Bearer " + data.accessToken(viewer, "VIEWER")))
       .andExpect(status().isForbidden())
       .andExpect(jsonPath("$.status").value(403));
}

@Test
void permissionMatchingPathPatternIs200() throws Exception {
    mvc.perform(get("/api/v1/users/" + admin.getId())
            .header("Authorization", "Bearer " + data.accessToken(admin, "ADMIN")))
       .andExpect(status().isOk())
       .andExpect(jsonPath("$.data.email").value("admin@example.dev"));
}

@Test
void logoutRevokesAndClearsCookie() throws Exception {
    String refresh = login();
    mvc.perform(post("/api/v1/auth/logout").cookie(new Cookie("refresh_token", refresh))
            .header("Authorization", "Bearer " + data.accessToken(admin, "ADMIN")))
       .andExpect(status().isNoContent())
       .andExpect(header().string("Set-Cookie", containsString("Max-Age=0")));
    mvc.perform(post("/api/v1/auth/refresh").cookie(new Cookie("refresh_token", refresh)))
       .andExpect(status().isUnauthorized());
}
```

`TestDataFactory.user(email, password, role, "GET /api/v1/users/{id}", ...)` creates the permissions, role and user, and issues a real JWT for that user. The tests are not `@Transactional`: they commit like production, so both the lazy-loading bug and the effect of `noRollbackFor` are visible. Each test calls `data.reset()` in `@BeforeEach`.

The 29 tests include 4 rotation/logout tests, 3 tests for 401/403/200 and 2 method-security tests. The per-request permission lookup was not load-tested, and nothing ran on a real MySQL/PostgreSQL.
::::

## Remember

- [ ] A refresh token is a random string stored as a hash, not a JWT.
- [ ] Reuse detection is correct thanks to the row lock and `noRollbackFor`.
- [ ] `LazyInitializationException` after a `@Transactional` service: read data inside the transaction.
- [ ] How roles, authorities and permissions differ, and where each rule belongs.
- [ ] A per-request permission lookup costs a round-trip; a cache needs eviction.
- [ ] A catch-all `Exception` handler swallows 403 into 500.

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
