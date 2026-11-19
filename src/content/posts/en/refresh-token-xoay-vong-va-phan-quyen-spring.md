---
title: "Rotating refresh tokens and permission-based authorization in Spring Security"
description: "Hands-on Spring Boot 4: opaque refresh tokens stored as hashes, rotation with reuse detection, HttpOnly cookies, logout, purging expired tokens; then authorization: roles, authorities, permissions, URL rules with a custom AuthorizationManager, @PreAuthorize, and the bugs the lab ran into."
date: 2026-11-18
area: security
level: senior
kind: practice
series: backend-fundamentals
tags: [refresh-token, token-rotation, spring-security, authorization-manager, preauthorize, rbac]
---

> **Spring Security for REST APIs** series: [1. JWT with the resource server](/en/posts/spring-security-rest-jwt-resource-server) · **2. Refresh tokens and authorization**

With a 15-minute access token, users need a way to get a new one without logging in again, and a real way to log out. This post implements rotating refresh tokens on Spring Boot 4, then permission-based authorization stored in the database. Rotation theory is in [the authentication post](/en/posts/xac-thuc-session-cookie-va-jwt), RBAC theory and schema in [the authorization post](/en/posts/phan-quyen-rbac-sso-va-oauth2); here is code whose tests were run.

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

**Key idea:** a refresh token must be revocable, so it is a DB record. Store a hash, not the raw string, and attach a `familyId` to know which tokens came from the same login.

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

- **Opaque, not a JWT**: only the server reads a refresh token, so it needs no claims. A random string is shorter, reveals nothing, and removes the temptation to "just verify the signature and skip the DB".
- **SHA-256, not BCrypt**: the token already has 256 random bits and can't be guessed like a password, so a fast hash is enough and can be looked up through a `unique` index.
- **`familyId`** = one session on one device. Logging out one device revokes one family.

:::pitfall[The source contradicts itself about refresh tokens]{level=mid}
The theory part says a refresh token is a "random string, 7–30 days, stored in the DB". The practice part sets a cookie `refresh_token=<jwt>` with `Max-Age=259200` (3 days) and stores the raw token. Pick one clear contract: a random string, stored as a **hash**, TTL in configuration (`app.jwt.refresh-ttl=7d`), and the cookie using that same TTL.
:::

## 2. Rotation with reuse detection

**Key idea:** a valid token is revoked and a successor is issued in the same family. A **revoked** token showing up again means two parties hold the same token, so revoke the whole family and answer 401.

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

Three small details decide right from wrong:

- **`@Lock(PESSIMISTIC_WRITE)`** on `findByTokenHash`: two tabs refreshing at once means the second request waits, then sees the token revoked. Without the lock both get a new token and the family forks.
- **`noRollbackFor`**: on reuse we throw to answer 401. By default `@Transactional` rolls back on a `RuntimeException`, which would **undo** the family revocation `UPDATE`. The lab's test asserts the family is revoked after the 401.
- **An injected `Clock`**: tests can move time instead of `Thread.sleep`.

:::tradeoff[Reuse detection versus kicking out real users]{level=senior}
Reuse detection sometimes hits the innocent: on a flaky network the client sends a refresh, the server rotates, the response is lost, the client retries with the old token → the whole family is revoked and the user must log in again.

Mitigations: a short **grace period** (a few seconds) during which the just-rotated token returns the same successor, and an SPA that allows only one refresh in flight. The price: a fast thief inside that window gets through too. Financial systems usually choose strict; content apps choose forgiving.
:::

## 3. Cookie, refresh endpoint and logout

**Key idea:** the refresh token travels in an `HttpOnly` cookie with a narrow `Path`; the access token travels in the body. Logout revokes this device's family and clears the cookie with `Max-Age=0`.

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

- `SameSite=Strict` plus a narrow `Path` replaces a CSRF token for the cookie-based endpoint. If the frontend lives on an entirely different site (different eTLD+1), `Strict` won't send the cookie; then you need `None` + a CSRF token or an `Origin` check.
- The `InvalidRefreshTokenException` handler returns 401 **and** clears the cookie, so the client doesn't loop forever with a dead token.
- An already issued access token lives until its 15 minutes run out after logout. To cut it immediately you need a `jti` denylist or a per-user "token version" ([ways to revoke JWTs](/en/posts/xac-thuc-session-cookie-va-jwt)).

:::pitfall[LazyInitializationException when reading roles after the transaction closed]{level=mid}
The lab's first version returned `Rotated(User user, String token)` and let the controller call `r.user().getRoles()`. The refresh test returned **500**: `LazyInitializationException: Could not initialize proxy [User#3] - no session`.

Why: `current.getUser()` is a lazy proxy; the transaction (and the Hibernate session) closes when `rotate()` returns; with `spring.jpa.open-in-view=false` the controller has no session. Fix: read email and roles **inside** the transaction and return a plain data record. Don't fix it by re-enabling open-in-view or `FetchType.EAGER`. More on the persistence context: [JPA persistence context and N+1](/en/posts/jpa-persistence-context-va-n-plus-1).
:::

## 4. Purging expired tokens

**Key idea:** expired and revoked tokens stay in the table; a nightly job deletes them with one `DELETE`. With several instances, lock so only one runs it.

```java
@Scheduled(cron = "0 0 2 * * *")   // 02:00 in the server's time zone
@Transactional
public void purgeExpired() {
    int deleted = tokens.deleteExpiredBefore(clock.instant());
    log.info("Purged {} expired refresh tokens", deleted);
}
```

It needs `@EnableScheduling` on the application class. Three things a senior adds: ShedLock (or a DB lock) for multiple instances, an explicit `zone` on the cron, and batched deletes on a large table to avoid long locks. Covered in depth in [cron jobs](/en/posts/cron-job) and [deleting old data safely](/en/posts/xoa-du-lieu-cu-an-toan).

## 5. Roles, authorities and permissions in Spring

**Key idea:** Spring has a single concept, `GrantedAuthority` (a string). A role is an authority prefixed with `ROLE_`; a permission is an authority you name yourself, or, as in the lab, a (method, path) rule stored in the DB.

| You write | Spring stores / compares |
| --- | --- |
| `.roles("ADMIN")` | authority `ROLE_ADMIN` |
| `hasRole('ADMIN')` | compares with `ROLE_ADMIN` |
| `.authorities("CREATE_USER")` | authority `CREATE_USER` |
| `hasAuthority('CREATE_USER')` | exact string match |

:::pitfall[The "Authority = standing, Permission = action" paragraph is misleading]{level=mid}
The source adds a "supplementary" paragraph calling an authority a "standing" (ADMIN, MANAGER) and a permission an "action". In Spring the opposite is closer: a **role** is the group (the standing), while authority is the general concept that covers roles (`ROLE_ADMIN`), action permissions (`CREATE_USER`) and even `FACTOR_PASSWORD`. In an interview: "a role is an authority with the ROLE_ prefix".
:::

Two places to put rules:

- **URL rules** in `authorizeHttpRequests`: coarse, centralised, run before the controller.
- **Method security** with `@EnableMethodSecurity` + `@PreAuthorize`: close to the business, can read parameters (`#id`), runs in the bean's proxy.

## 6. DB permissions with a custom AuthorizationManager

**Key idea:** each permission is (method, path pattern), attached to roles through `permission_role`. An `AuthorizationManager` takes the roles from the token, loads those roles' permissions with **one** JOIN query, and matches them against the request.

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

- **Path patterns, not string equality**: the permission stores `/api/v1/users/{id}`, the request is `/api/v1/users/42`. `PathPatternParser` matches the way Spring MVC maps controllers.
- Wiring into the chain: `.requestMatchers("/api/v1/**").access(permissionCheck)`.
- Changing a role's permissions is a data change, no redeploy, and takes effect **immediately** because it is looked up per request.

:::tradeoff[A DB lookup per request or a permission cache]{level=senior}
The lab hits the DB per request: one indexed JOIN, correct the moment permissions change. Under high load that is one extra DB round-trip for **every** API call.

The usual approach: cache role → permissions (Caffeine in-process, or Redis with many instances) and **evict when a role or permission changes** (events or a short TTL). The price: a delay between editing permissions and the change taking effect, and one more failure source. Don't solve it by putting the permission list into the JWT: tokens bloat and stale permissions live until expiry.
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
- The **owning side** is the one with `@JoinTable`. Deleting from the owning side makes Hibernate delete the join rows first. The source says "DELETE role → JPA clears the join table (cascade)": true only because `Role` owns `permission_role`, and it isn't cascade. For `user_role`, owned by `User`, deleting an assigned `Role` **fails with a foreign key violation**, unless you first remove the role from its users or refuse to delete roles in use.
- The lab's `@DataJpaTest` asserts that after a replacement the old permission still exists, only the link is gone; it calls `em.flush(); em.clear()` to test real SQL, not just the first-level cache.
::::

## 7. Two layers: URL permission and @PreAuthorize

**Key idea:** the URL permission answers "may this role call this endpoint"; `@PreAuthorize` and the service answer rules the URL can't express. The lab requires all three for `DELETE /users/{id}`.

```java
@DeleteMapping("/{id}")
@PreAuthorize("hasRole('ADMIN')")
public ResponseEntity<Void> delete(@PathVariable Long id, Authentication auth) {
    userService.delete(id, auth.getName());   // the service refuses self-deletion
    return ResponseEntity.noContent().build();
}
```

- Role HR has the `DELETE /api/v1/users/{id}` permission but isn't ADMIN → passes the filter, blocked by `@PreAuthorize` → 403.
- ADMIN with the permission → 204; ADMIN deleting themselves → 400 from the business rule in the service.
- Rules like "only users of the same company" or "never delete SUPER_ADMIN" belong in the service, because they need data. These are exactly what AI-generated code tends to miss.

:::pitfall[A catch-all handler turns 403 into 500]{level=senior}
`@PreAuthorize` throws `AccessDeniedException` **inside** the controller call, so `@RestControllerAdvice` sees it. If the advice has an `@ExceptionHandler(Exception.class)` returning 500, unauthorized users get 500 "Unexpected error". The lab tried removing the dedicated handler: the test expected 403 and got 500.

Fix: add a handler for `AccessDeniedException` that re-throws it so `ExceptionTranslationFilter` answers 403 through the `AccessDeniedHandler` (or return a 403 ProblemDetail yourself). A test for the forbidden case exposes this class of bug immediately.
:::

```java
@ExceptionHandler(org.springframework.security.access.AccessDeniedException.class)
void accessDenied(org.springframework.security.access.AccessDeniedException ex) {
    throw ex;   // let security answer 403 instead of falling into the catch-all 500
}
```

## 8. Tests: proving the flow works

**Key idea:** security flows need integration tests that run the real filter chain: 200 with permission, 403 without, 401 when an old token is replayed. The lab uses `@SpringBootTest` + MockMvc and a `TestDataFactory` that creates users with exactly the permissions a test needs.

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
::::

Run results (JDK 21, Spring Boot 4.0.3, H2): `mvn test` ran 29 tests, 28 passed, 1 skipped (the Testcontainers test; Docker couldn't run on this machine). They include 4 rotation/logout tests, 3 tests for 401/403/200 and 2 method-security tests. The per-request permission lookup was not load-tested, and nothing ran on a real MySQL/PostgreSQL.

## Remember

- Explain why a refresh token is a random string stored as a hash, not a JWT.
- Draw the reuse-detection flow and name the two code details that make it correct (row lock, `noRollbackFor`).
- Know why `LazyInitializationException` appears after a `@Transactional` service returns, and the right fix.
- Tell roles, authorities and permissions apart in Spring, and where each kind of rule belongs.
- Know the cost of a per-request DB permission lookup and how to cache it with eviction.

## Interview questions

### Junior

:::interview[Why do we need a refresh token if we already have an access token?]{level=junior}
**So the access token can be short-lived (minutes) without users logging in constantly, and so the server has a place to revoke the session.**

An access token is verified without the DB, so it can't be revoked; the refresh token lives in the DB, so logout or blocking an account takes effect at the next refresh.
:::

:::interview[What is the difference between hasRole('ADMIN') and hasAuthority('ADMIN')?]{level=junior}
**`hasRole('ADMIN')` compares with the authority `ROLE_ADMIN`; `hasAuthority('ADMIN')` matches the exact string `ADMIN`.**

A role is just an authority with the `ROLE_` prefix. Mixing the two styles is a common source of puzzling 403s.
:::

### Mid

:::interview[Why store a hash of the refresh token, and why SHA-256 rather than BCrypt?]{level=mid}
**Hashing means a DB leak doesn't leak usable tokens; SHA-256 is enough because the token has 256 random bits and can't be guessed like a password.**

BCrypt is slow to resist guessing weak passwords; random tokens don't need that, and a deterministic hash can be looked up through a unique index.
:::

:::interview[A @Transactional service returns an entity, the controller calls getRoles() and gets LazyInitializationException. Why, and how do you fix it?]{level=mid}
**A lazy collection can only load while the Hibernate session is open, and the session closes with the transaction; with open-in-view off, the controller has no session.**

Fix it by building the data you need (a DTO/record) inside the transaction, or with a fetch join / entity graph. Don't fix it with open-in-view or `EAGER`.
:::

:::interview[Why can @ExceptionHandler(Exception.class) give unauthorized users a 500?]{level=mid}
**Because `@PreAuthorize` throws `AccessDeniedException` during the controller call, the advice catches it before security does, and the catch-all returns 500.**

Add a dedicated handler for `AccessDeniedException` (re-throw or return 403), and test the forbidden case.
:::

### Senior

:::interview[Design rotating refresh tokens with reuse detection. Where is the implementation easy to get wrong?]{level=senior}
**Each refresh revokes the old token and issues a new one in the same family; a revoked token showing up again revokes the whole family. The traps are concurrency, transactions and user experience.**

- Two parallel refreshes: use a row lock or a conditional update, otherwise the family forks.
- Throwing after revoking the family: needs `noRollbackFor`, otherwise the revocation rolls back.
- Lost responses: consider a short grace period, and a single refresh in flight on the client.
- Log reuse warnings for investigation.
:::

:::interview[You check (method, path) permissions in the DB on every request. What changes in production?]{level=senior}
**Cache role → permissions (in-process or Redis) with eviction when permissions change, measure latency, and still keep permissions out of the JWT.**

Pre-compile path patterns instead of parsing them per request. Agree on an acceptable delay for permission changes. Keep data-based business rules (same company, record ownership) in the service, because URLs can't express them.
:::

:::interview[What happens with a JPA many-to-many when you delete a Role that is assigned to users?]{level=senior}
**It depends on the owning side: if `User` owns `user_role`, deleting the `Role` fails with a foreign key violation; Hibernate only removes join rows when deleting from the owning side.**

Remove the role from its users first (in the same transaction) or refuse to delete a role in use with a clear 409. Never put `CascadeType.REMOVE` on a many-to-many.
:::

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

---

Notes based on Hỏi Dân IT course material, rewritten and extended in my own words.
