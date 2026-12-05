---
title: "Testing Spring Boot: slice tests, integration tests and Testcontainers"
description: "What @WebMvcTest, @DataJpaTest and other slices load, @SpringBootTest with MockMvc or a real server, the @Transactional-in-tests traps, context caching, Testcontainers with @ServiceConnection, testing security with real JWTs, and the Spring Boot 4 testing changes, through a working lab."
date: 2026-11-18
area: spring
level: senior
access: pro
kind: practice
series: backend-fundamentals
tags: [spring-boot-test, webmvctest, datajpatest, testcontainers, integration-test, mockmvc]
---

> **Testing in Spring Boot** series: [1. Unit testing with JUnit and Mockito](/en/posts/unit-test-junit-5-va-mockito) · **2. Slice tests and Testcontainers**

Most bugs in a REST service live at the seams: wrong JSON mapping, validation that never runs, a query that fails on the real DB, security answering 500 instead of 403. This post tests those seams with slice tests, integration tests and Testcontainers while keeping the suite fast. Examples come from a Spring Boot 4.0.3 lab: `mvn test` runs 29 tests, 28 pass, 1 is skipped.

:::summary
```mermaid
flowchart TD
  A{"What must the test answer?"} -->|"Logic"| U["Unit test, no Spring"]
  A -->|"HTTP layer"| C["@WebMvcTest"]
  A -->|"Repository and SQL"| D["@DataJpaTest + flush/clear"]
  A -->|"Whole flow, authorization"| E["@SpringBootTest + Testcontainers"]
```

- A **slice test** loads one layer: `@WebMvcTest` (web), `@DataJpaTest` (JPA + DB, rolled back after each test).
- `@SpringBootTest` loads the whole app; `MockMvc` runs on the test thread, `RANDOM_PORT` is real HTTP.
- In `@DataJpaTest`, call `flush()` + `clear()`, or you only test the first-level cache.
- `@Transactional` on integration tests **hides bugs**; important tests should really commit.
- **Testcontainers** + `@ServiceConnection`: a real DB in Docker, Boot picks up URL, user and password.

**Read on if:** your test suite keeps slowing down, or passes on H2 and fails in production.
:::

::::sheet
### Pick the test by the question
Each test type answers one question. A **slice test** loads one slice of the app, so it is fast; **@SpringBootTest** loads the whole app.

| Annotation | Answers |
| --- | --- |
| `@WebMvcTest` | URL, status, JSON, validation |
| `@DataJpaTest` | Mapping, queries, constraints |
| `@SpringBootTest` | Whole flow, real security |
| Testcontainers | Real database behaviour |

### Slice testing the web layer
`@WebMvcTest` loads the controller, advice, Jackson and validation; services are replaced with **@MockitoBean**. The slice uses the **default** security chain, not yours.

```java
@WebMvcTest(UserController.class)
class UserControllerWebMvcTest {
  @Autowired MockMvc mvc;
  @MockitoBean UserService userService;
  // tests add @WithMockUser
  // and .with(csrf())
}
```

### Repositories: flush and clear
`@DataJpaTest` rolls back after each test. Call **flush()** so real SQL runs, and **clear()** so the next read hits the DB, not the object in memory.

```mermaid
flowchart TD
  A["save(role)"] --> B["flush(): INSERT to DB"]
  B --> C["clear(): drop first-level cache"]
  C --> D["findById: read back from DB"]
  D --> E["assert on real data"]
```

### MockMvc or a real server
`MockMvc` runs the request on the **test thread**, with no server. `RANDOM_PORT` starts real Tomcat and sends real HTTP; slower but closer to production.

| | MockMvc | RANDOM_PORT |
| --- | --- | --- |
| Server | None | Real Tomcat |
| Thread | Test thread | Server thread |
| `@Transactional` rollback | Yes | No |

### The @Transactional test trap
The test's transaction stays open the whole time, so it **hides bugs** production will hit. Important tests should really commit and clean up in `@BeforeEach`.

- Hides `LazyInitializationException` on lazy relations
- Hides constraint errors raised at commit
- `AFTER_COMMIT` listeners never run
- Has no effect with `RANDOM_PORT`

### Testcontainers and fast suites
**Testcontainers** runs real PostgreSQL in Docker; `@ServiceConnection` lets Boot pick up URL, user and password. Every different configuration creates a new **context**.

- Share one container across the whole suite
- Keep `@MockitoBean` combinations identical across classes
- Avoid `@DirtiesContext`, it forces a context restart
- Pin the image: `postgres:17-alpine`, not `latest`

### Remember
- Choose the test by the question, not by habit.
- Slice tests don't prove authorization rules are right.
- With `IDENTITY`, constraint errors throw right at `save()`.
- Boot 4 removed `@MockBean`; use `@MockitoBean` since Boot 3.4.
### Interview points
- `@WebMvcTest` vs `@SpringBootTest`? → Web layer only, the rest is mocked.
- `@Transactional` on integration tests? → Hides bugs; commit for real, clean up.
- Suite takes 15 minutes? → First count how many contexts get created.
### Common mistakes
- Forgetting `clear()`, so the test passes with a wrong join-table mapping.
- Using H2 instead of the real DB, missing collation and locking differences.
- A catch-all `@ExceptionHandler(Exception.class)` turning 403 into 500.
::::

## 1. The problem

The delete-user API has `@PreAuthorize("hasRole('ADMIN')")`. The slice test passes. In production a regular user gets **200**, and an admin deleting themselves gets **500** instead of 400. The slice doesn't load `SecurityConfig`, so no test saw either bug.

## 2. Key idea

Choose the test type by **the question it must answer**, not by habit. Slices are fast because they skip unrelated beans: `@Service` isn't loaded into `@WebMvcTest`; you supply it with `@MockitoBean`.

| Annotation | Loads | Answers |
| --- | --- | --- |
| (Mockito only) | no Spring | business logic |
| `@WebMvcTest(X.class)` | controller, advice, Jackson, validation, default security | URLs, status, JSON, validation |
| `@DataJpaTest` | entities, repositories, DataSource | mapping, queries, constraints |
| `@SpringBootTest` + MockMvc | whole context, no server | the full flow through the real security chain |
| `@SpringBootTest(RANDOM_PORT)` | whole context + real Tomcat | cookies, container filters, thread switches |

### 2.1 Common traps

| Trap | Effect | Fix |
| --- | --- | --- |
| No `flush()` + `clear()` in `@DataJpaTest` | rereads the in-memory object; wrong mappings still pass | always `flush()`, `clear()` before rereading |
| `IDENTITY` ids | `save()` already ran the INSERT; unique errors throw at `save` | `assertThatThrownBy(() -> repo.saveAndFlush(dup))` |
| `@Transactional` on integration tests | no rollback with `RANDOM_PORT`; hides `LazyInitializationException`; `AFTER_COMMIT` never runs | commit for real, clean up data |
| Slice tests for authorization | slices use the default chain, not yours | `@SpringBootTest` with real JWTs |
| A different `@MockitoBean` set per class | each set is a new Spring context | share a base class, avoid `@DirtiesContext` |

### 2.2 What changed in Spring Boot 4?

- Test starters per module: `spring-boot-starter-webmvc-test`, `-data-jpa-test`; slice packages moved accordingly.
- `@MockBean` is gone; use `@MockitoBean` (available since Boot 3.4).
- JUnit 6 (same Jupiter API); `RestTestClient` added.

## 3. In Java

```java
@DataJpaTest
@AutoConfigureTestDatabase(replace = AutoConfigureTestDatabase.Replace.NONE) // keep the datasource, no H2
@Testcontainers(disabledWithoutDocker = true)
class UserRepositoryPostgresTest {
    @Container @ServiceConnection
    static PostgreSQLContainer postgres = new PostgreSQLContainer("postgres:17-alpine"); // pinned

    @Autowired UserRepository users;
    @Autowired TestEntityManager em;

    @Test
    void savesRolesThroughJoinTable() {
        User u = users.save(new User("an@x.vn", Set.of(role("HR"))));
        em.flush(); em.clear();                    // real SQL runs, the next read hits the DB
        assertThat(users.findWithRolesById(u.getId()).orElseThrow().getRoles())
            .extracting(Role::getName).containsExactly("HR");
    }
}
```

One shared container: declare it as `@Bean @ServiceConnection` in a `@TestConfiguration` and `@Import` it everywhere. Other languages: Testcontainers exists for Go, Node.js, .NET and Python.

::::deep[Authorization tests with real JWTs]
The integration test signs tokens with the app's own `JwtEncoder`, creates users with **exactly** the permissions the test needs, then checks:

| Scenario | Expected |
| --- | --- |
| wrong password, no token, tampered signature | 401, `WWW-Authenticate: Bearer`, `application/problem+json` |
| role missing the permission | 403 |
| missing ADMIN on a `@PreAuthorize` method | 403 |
| reusing an old refresh token | 401 and the whole family revoked |

`@PreAuthorize` throws `AccessDeniedException` **inside** the controller, so an advice with `@ExceptionHandler(Exception.class)` swallows it and returns 500. You only see this with the real advice, real method security and the real chain together.
::::

## 4. Working with AI

**Give the AI:** `@WebMvcTest` skeletons for every endpoint, an authorization test matrix, shared Testcontainers config.

**Check in AI-written code:**

- [ ] `@DataJpaTest` calls `flush()` + `clear()` before rereading.
- [ ] No `@Transactional` on `RANDOM_PORT` tests or key flow tests.
- [ ] Authorization is tested with `@SpringBootTest`, not slices.
- [ ] No `@MockBean`, no unexplained `@DirtiesContext`.
- [ ] Testcontainers images have pinned versions, never `latest`.

## 5. Exercises

### Exercise 1: "Authorization tested"

The AI writes a `@WebMvcTest(UserController.class)` with `@WithMockUser(roles = "USER")` calling `DELETE /api/v1/users/2`, expecting 403, noted as "authorization tested". It fails: 200. The AI suggests adding `@EnableMethodSecurity` to the test. What do you think?

::::deep[Solution to Exercise 1]
The slice doesn't load `SecurityConfig` (it needs a `@Component` the slice skips), so `@PreAuthorize` has no effect. Adding `@EnableMethodSecurity` makes the test pass but still doesn't exercise your real chain (URL rules, the roles converter).

Keep the slice for error mapping and JSON. Move authorization tests to `@SpringBootTest` + MockMvc with JWTs signed by the app's `JwtEncoder`: regular user 403, admin 204, admin deleting themselves 400.
::::

### Exercise 2: Suite went from 2 to 9 minutes

`org.springframework.test.context.cache=DEBUG` reports 14 contexts for 40 test classes. Each class declares its own `@MockitoBean`s and three use `@DirtiesContext`. How do you fix it?

::::deep[Solution to Exercise 2]
Every different set of `@MockitoBean`, `@TestPropertySource`, profiles or `@Import` is a different cache key, meaning one more app startup (and maybe one more container). `@DirtiesContext` throws the context away.

Fix: one base class for integration tests with the same `@MockitoBean`s (mock only external systems) and the same `@Import(PostgresConfig.class)`; replace `@DirtiesContext` with data cleanup in `@BeforeEach`. Target: one context for `@SpringBootTest`, one for `@DataJpaTest`. Move integration tests to `failsafe` (`*IT.java`) to run them in parallel on CI.
::::

## Summary

- Choose the test type by the question it must answer.
- Slices don't prove authorization; use `@SpringBootTest` with real JWTs.
- `flush()` + `clear()` in `@DataJpaTest`.
- `@Transactional` on integration tests hides bugs.
- Keep `@MockitoBean` sets identical; share one container.

Read more: [Unit testing with JUnit and Mockito](/en/posts/unit-test-junit-5-va-mockito).

## Useful phrases for interviews

- "A slice test proves the controller; it doesn't prove the authorization rules."
- "I flush and clear the persistence context so the test hits real SQL."
- "With identity ids, Hibernate inserts on persist, so the constraint violation shows up at save."
- "A transactional test hid our LazyInitializationException; production didn't."
- "With a random port, the test transaction can't roll back the server's work."
- "Every distinct set of mocked beans is a new application context."
- "With a service connection, Boot reads the JDBC URL straight from the container."
- "We sign test tokens with the application's own encoder, so they go through the real filter chain."
- "Our integration tests use one shared Postgres container for the whole suite."
- "MockitoBean replaced MockBean in Boot 3.4, and Boot 4 removed MockBean entirely."
