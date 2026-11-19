---
title: "Testing Spring Boot: slice tests, integration tests and Testcontainers"
description: "What @WebMvcTest, @DataJpaTest and other slices load, @SpringBootTest with MockMvc or a real server, the @Transactional-in-tests traps, context caching, Testcontainers with @ServiceConnection, testing security with real JWTs, and the Spring Boot 4 testing changes, through a working lab."
date: 2026-11-18
area: spring
level: senior
kind: practice
series: backend-fundamentals
tags: [spring-boot-test, webmvctest, datajpatest, testcontainers, integration-test, mockmvc]
---

> **Testing in Spring Boot** series: [1. Unit testing with JUnit and Mockito](/en/posts/unit-test-junit-5-va-mockito) · **2. Slice tests and Testcontainers**

Most bugs in a REST service live at the seams: wrong JSON mapping, validation that never runs, a query that fails on the real DB, security answering 500 instead of 403. This post shows how to test those seams with slice tests, integration tests and Testcontainers while keeping the suite fast. Every example comes from a Spring Boot 4.0.3 lab: `mvn test` runs 29 tests, 28 pass, 1 is skipped.

:::summary
- A slice test loads **one slice** of the app: `@WebMvcTest` (controller, advice, JSON, validation, security), `@DataJpaTest` (JPA + DB, rolled back after each test).
- `@SpringBootTest` loads the whole app; with `MockMvc` the request runs on the test thread, with `RANDOM_PORT` it's real HTTP through a server.
- In `@DataJpaTest`, call `flush()` + `clear()` so real SQL runs, otherwise you only test the first-level cache.
- `@Transactional` on a test easily hides bugs: lazy loading, commit-time constraint errors. Important integration tests should really commit and clean up after themselves.
- Testcontainers + `@ServiceConnection`: a real DB in Docker, Boot picks up URL/user/password automatically.
- Trap #1: every different combination of `@MockitoBean` creates a new Spring context, and the suite gets slower without anyone knowing why.

**Picture it:** a unit test checks single gears, a slice test mounts one assembly (the gearbox) on a test rig, an integration test starts the whole car in the workshop with real fuel.
:::

**At a glance:**

```mermaid
flowchart TD
  A{"Which question?"} -->|"HTTP layer"| C["@WebMvcTest"]
  A -->|"Repository and SQL"| D["@DataJpaTest + flush/clear"]
  A -->|"Whole flow"| E["@SpringBootTest"]
  E --> F{"Need real HTTP?"}
  F -->|"No"| G["MockMvc"]
  F -->|"Yes"| H["RANDOM_PORT"]
  D --> I["Testcontainers + @ServiceConnection"]
  E --> I
  I --> J["Few configs, cached context"]
```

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

## 1. A map of Spring Boot test types

**Key idea:** pick the test type by the question you need answered, not by habit. Slices answer questions about one layer; `@SpringBootTest` answers questions about the whole flow.

| Annotation | Loads | Answers |
| --- | --- | --- |
| (nothing, just Mockito) | no Spring | is the business logic right ([part 1](/en/posts/unit-test-junit-5-va-mockito)) |
| `@WebMvcTest(XController.class)` | that controller, `@ControllerAdvice`, Jackson, validation, filters, Spring Security | URLs, status codes, JSON, validation, error mapping |
| `@DataJpaTest` | entities, repositories, `EntityManager`, DataSource (embedded DB by default) | mappings, queries, constraints |
| `@JsonTest` | Jackson `ObjectMapper` and `JacksonTester` | date formats, field names, `@JsonInclude` |
| `@SpringBootTest` + `@AutoConfigureMockMvc` | full context, no real server | full flow through the real security chain |
| `@SpringBootTest(webEnvironment = RANDOM_PORT)` | full context + real server | real HTTP behaviour: container filters, cookies, thread hops |

Slices are fast because they skip unrelated beans. Ordinary `@Service` and `@Component` beans are **not** loaded into `@WebMvcTest`; you supply them with `@MockitoBean`.

## 2. @WebMvcTest: testing the HTTP layer

**Key idea:** `@WebMvcTest` checks what a unit test can't see: URLs mapped to the right method, `@Valid` actually running, JSON with the right fields, exceptions mapped to the right status. The service is replaced by a `@MockitoBean`.

```java
@WebMvcTest(UserController.class)
class UserControllerWebMvcTest {
    @Autowired MockMvc mvc;
    @MockitoBean UserService userService;

    @Test
    @WithMockUser
    void invalidBodyReturnsProblemDetailWithAllFieldErrors() throws Exception {
        mvc.perform(post("/api/v1/users").with(csrf()).contentType(MediaType.APPLICATION_JSON)
                .content("""
                        {"name":" ","email":"not-an-email","password":"123"}"""))
           .andExpect(status().isBadRequest())
           .andExpect(content().contentType(MediaType.APPLICATION_PROBLEM_JSON))
           .andExpect(jsonPath("$.errors[*].field", hasItem("email")));
        verify(userService, never()).create(any());
    }
}
```

The four tests in the lab check: 201 + a `Location` header + no `password` field; 400 with **all** field errors; `DuplicateResourceException` → 409; malformed JSON → 400, not 500.

:::pitfall[A slice test runs the default security chain, not yours]{level=senior}
In the lab, `SecurityConfig` is not loaded into the slice (it needs `PermissionAuthorizationManager`, a `@Component` the slice skips). The slice uses Spring Security's default chain: every request must be authenticated and **CSRF is on**. So the tests need `@WithMockUser` (or `.with(jwt())`) and `.with(csrf())`, even though the real API disables CSRF for `/api/**`.

Consequence: `@WebMvcTest` proves the controller is right, **not** that your authorization rules are. Test authorization with `@SpringBootTest` (section 5), or `@Import(SecurityConfig.class)` together with all its dependencies.
:::

## 3. @DataJpaTest: testing repositories against a DB

**Key idea:** `@DataJpaTest` runs JPA against an embedded DB, each test in a transaction that is rolled back. To see real SQL and real errors, call `flush()` to push SQL to the DB and `clear()` so the next read doesn't come from the persistence context.

```java
@Test
void replaceKeepsPermissionsRowsAndRewritesJoinTable() {
    Permission a = permissions.save(new Permission("A", "/api/v1/a", "GET", "X"));
    Permission b = permissions.save(new Permission("B", "/api/v1/b", "GET", "X"));
    Role r = new Role("HR");
    r.getPermissions().add(a);
    roles.save(r);
    em.flush(); em.clear();                  // force real SQL, otherwise we only test the 1st-level cache

    Role loaded = roles.findWithPermissionsById(r.getId()).orElseThrow();
    loaded.replacePermissions(Set.of(permissions.getReferenceById(b.getId())));
    em.flush(); em.clear();

    Role again = roles.findWithPermissionsById(r.getId()).orElseThrow();
    assertThat(again.getPermissions()).extracting(Permission::getName).containsExactly("B");
    assertThat(permissions.count()).isEqualTo(2);   // A still exists, only the link is gone
}
```

Without `clear()`, `findWithPermissionsById` hands back the very object in memory, and the test is green even if the join-table mapping is wrong. The persistence context and first-level cache are covered in [JPA persistence context and N+1](/en/posts/jpa-persistence-context-va-n-plus-1).

:::pitfall[With IDENTITY, save() already ran the INSERT; the constraint error comes from save, not flush]{level=senior}
The lab's first unique-`(api_path, method)` test did `save(A)`, `save(A2)` and expected the error at `flush()`. Result: red, because the exception was thrown at `save(A2)`. The reason: with `GenerationType.IDENTITY` the DB generates the id, so Hibernate must INSERT as soon as you `persist` to learn the id; it can't wait for the flush. With `SEQUENCE` the INSERT is deferred to the flush.

Fix: wrap both steps in the assertion, `assertThatThrownBy(() -> permissions.saveAndFlush(dup))`. The broader lesson: when the error surfaces depends on the id strategy; code that handles `DataIntegrityViolationException` must sit where it actually receives it.
:::

## 4. @SpringBootTest: MockMvc or a real server

**Key idea:** `@SpringBootTest` + `MockMvc` loads the whole context and goes through the real security chain, but the request runs on the test's thread with no server. `RANDOM_PORT` starts a real Tomcat and sends real HTTP; slower, but closer to production.

| | `MockMvc` (MOCK) | `RANDOM_PORT` + `RestTestClient` / `TestRestTemplate` |
| --- | --- | --- |
| Server | none, calls `DispatcherServlet` directly | real Tomcat on a random port |
| Thread | same thread as the test | a server thread |
| `@Transactional` on the test | can roll back the request | does **not** roll back (different thread) |
| Can check | controllers, Spring filters, security | plus: container filters, real cookies, timeouts, encoding |

`RestTestClient` is the new test client in Spring Framework 7, usable with MockMvc or a live server. `TestRestTemplate` still exists in Boot 4 but moved to its own module; the course saying it was "replaced" isn't accurate.

:::pitfall[@Transactional on an integration test hides bugs]{level=senior}
The course suggests `@Transactional` to roll back after each test. Three problems:

- **No effect with `RANDOM_PORT`**: the request runs on a server thread, really commits, and the data leaks into the next test.
- **Hides `LazyInitializationException`**: the test's transaction stays open, so code that touches a lazy relation after the service returned still works. Production (with `open-in-view=false`) blows up.
- **Hides commit-time errors**: deferred constraints, and `@TransactionalEventListener(AFTER_COMMIT)` never runs because nothing commits.

The lab hit exactly the second bug: refresh returned 500 because the controller read `user.getRoles()` after the transaction closed. `AuthFlowIntegrationTest` does **not** use `@Transactional`, so it caught it. Alternative clean-up: `TestDataFactory.reset()` in `@BeforeEach`, or each test creating its own data with unique emails.
:::

## 5. Testing security with real JWTs

**Key idea:** authorization integration tests should use real tokens, signed by the application's own `JwtEncoder`, going through the real filter chain. A `TestDataFactory` creates users with **exactly** the permissions each test needs and issues tokens for them.

```java
@TestComponent
public class TestDataFactory {
    // ... repositories, PasswordEncoder, JwtService via constructor
    public void reset() {
        tokens.deleteAll(); users.deleteAll(); roles.deleteAll(); permissions.deleteAll();
    }
    /** permissionSpecs like "GET /api/v1/users/{id}". Empty = a role with no permission. */
    public User user(String email, String password, String roleName, String... permissionSpecs) { ... }
    public String accessToken(User u, String roleName) {
        return jwt.issueAccessToken(u.getEmail(), List.of(roleName));
    }
}
```

The scenarios in `AuthFlowIntegrationTest` (12 tests, grouped with `@Nested`):

| Group | Scenario | Expected |
| --- | --- | --- |
| Authentication | wrong password; no token; tampered signature | 401, with `WWW-Authenticate: Bearer`, body `application/problem+json` |
| Authorization | role with a permission matching the path pattern; empty role | 200; 403 |
| MethodSecurity | URL permission but no ADMIN role; ADMIN deleting himself | 403 from `@PreAuthorize`; 400 |
| RefreshRotation | rotation; reusing an old token; logout; missing cookie | new token; 401 and whole family revoked; cookie `Max-Age=0`; 401 |

This post only covers how to test. Resource-server configuration is explained in [Spring Security for REST APIs](/en/posts/spring-security-rest-jwt-resource-server), refresh-token rotation and the permission-based `AuthorizationManager` in [rotating refresh tokens and permission-based authorization](/en/posts/refresh-token-xoay-vong-va-phan-quyen-spring); JWT theory is in the [authentication post](/en/posts/xac-thuc-session-cookie-va-jwt).

:::til[An integration test caught a catch-all handler turning 403 into 500]{level=senior}
`@PreAuthorize` throws `AccessDeniedException` **inside** the controller call, so `@RestControllerAdvice` sees it before Spring Security's filters do. An advice with `@ExceptionHandler(Exception.class)` swallows it and answers 500. In the lab, removing the handler that re-throws `AccessDeniedException` turned the `MethodSecurity` test red: expected 403, got 500. A slice test with mocks never sees this, because it needs the real advice, real method security and the real chain together.
:::

::::deep[The full AuthFlowIntegrationTest (repetition trimmed)]
```java
@SpringBootTest
@AutoConfigureMockMvc
@Import(TestDataFactory.class)
class AuthFlowIntegrationTest {
    @Autowired MockMvc mvc;
    @Autowired TestDataFactory data;
    @Autowired RefreshTokenRepository tokens;
    User admin;

    @BeforeEach
    void setUp() {
        data.reset();
        admin = data.user("admin@example.dev", "secret-pass-1", "ADMIN", "GET /api/v1/users/{id}", "POST /api/v1/users");
    }

    @Nested
    class Authorization {
        @Test
        void permissionMatchingPathPatternIs200() throws Exception {
            mvc.perform(get("/api/v1/users/" + admin.getId())
                    .header("Authorization", "Bearer " + data.accessToken(admin, "ADMIN")))
               .andExpect(status().isOk())
               .andExpect(jsonPath("$.data.email").value("admin@example.dev"));
        }

        @Test
        void roleWithoutPermissionIs403() throws Exception {
            User viewer = data.user("viewer@example.dev", "secret-pass-1", "VIEWER");
            mvc.perform(get("/api/v1/users/" + admin.getId())
                    .header("Authorization", "Bearer " + data.accessToken(viewer, "VIEWER")))
               .andExpect(status().isForbidden())
               .andExpect(jsonPath("$.status").value(403));
        }
    }

    @Nested
    class RefreshRotation {
        @Test
        void reusingARotatedTokenRevokesTheWholeFamily() throws Exception {
            String first = login();
            String second = mvc.perform(post("/api/v1/auth/refresh").cookie(new Cookie("refresh_token", first)))
                    .andReturn().getResponse().getCookie("refresh_token").getValue();

            mvc.perform(post("/api/v1/auth/refresh").cookie(new Cookie("refresh_token", first)))
               .andExpect(status().isUnauthorized())
               .andExpect(jsonPath("$.detail").value("refresh token reuse detected"));

            // the legitimate user's newest token died with the family (revocation committed despite the 401)
            mvc.perform(post("/api/v1/auth/refresh").cookie(new Cookie("refresh_token", second)))
               .andExpect(status().isUnauthorized());
            assertThat(tokens.findAll()).allMatch(RefreshToken::isRevoked);
        }
    }
}
```

The last test only works because the test is **not** `@Transactional`: the service uses `noRollbackFor` so the family revocation commits even though it answers 401, and the test checks that by reading back from the DB.

In `@WebMvcTest`, when you don't need a real token, use the `spring-security-test` post-processor: `.with(jwt().authorities(new SimpleGrantedAuthority("ROLE_ADMIN")))` builds a `JwtAuthenticationToken` without signing anything.
::::

## 6. Testcontainers: a real DB in Docker

**Key idea:** Testcontainers starts a real PostgreSQL/MySQL in Docker for your tests; `@ServiceConnection` (Boot 3.1+) lets Boot read URL, user and password from the container. The test catches differences that H2 hides.

```java
@DataJpaTest
@AutoConfigureTestDatabase(replace = AutoConfigureTestDatabase.Replace.NONE)  // keep our datasource, don't swap in H2
@Testcontainers(disabledWithoutDocker = true)   // no Docker on the machine: skipped, not failed
class UserRepositoryPostgresTest {

    @Container
    @ServiceConnection
    static PostgreSQLContainer postgres = new PostgreSQLContainer("postgres:17-alpine");

    @Autowired UserRepository users;

    @Test
    void uniqueEmailIsCaseSensitiveInPostgresSoTheServiceMustNormalize() {
        users.saveAndFlush(new User("A", "an@example.dev", "h", User.Gender.OTHER));
        users.saveAndFlush(new User("B", "AN@example.dev", "h", User.Gender.OTHER));   // UNIQUE compares bytes, not "emails"
        assertThat(users.count()).isEqualTo(2);
        assertThat(users.existsByEmailIgnoreCase("An@Example.DEV")).isTrue();
    }
}
```

**Actual status:** this test compiles but was **skipped** when I ran the suite, because the Docker engine on my machine was stopped. The outcome it asserts (PostgreSQL stores two emails that differ only in case) is the known behaviour of `UNIQUE` on `varchar` with the default collation, not confirmed by this run.

Why to prefer the real DB over H2 (syntax, date functions, locking, collation) is already a trade-off in the [Spring Boot implementation plan post](/en/posts/pet-project-api-va-trien-khai); not repeated here.

::::deep[Keeping Testcontainers fast: one container for the whole suite]
- **A static container** in a shared abstract class, or a `@TestConfiguration` declaring `@Bean @ServiceConnection PostgreSQLContainer`: every test class sharing the context shares one container instead of one per class.
- **Start once per JVM**: declare the container in a `static {}` block and call `start()`; Ryuk cleans it up when the JVM exits.
- **Reuse across local runs**: `withReuse(true)` + `testcontainers.reuse.enable=true` in `~/.testcontainers.properties`; not on CI.
- **Small, pinned images**: `postgres:17-alpine`, never `latest`, so tests don't change behaviour when a new image ships.
- **Run locally against containers**: Boot 3.1+ lets a `TestApplication` call `SpringApplication.from(App::main).with(ContainersConfig.class).run(args)` to run the dev app with a DB in Docker.
- **Testcontainers 2.x** (with Boot 4): artifacts renamed to `testcontainers-postgresql`, `testcontainers-junit-jupiter`, and the PostgreSQL class lives in the new package `org.testcontainers.postgresql`.
- If your Docker isn't on the default socket (Colima, OrbStack...), set `DOCKER_HOST` or `docker.host` in `~/.testcontainers.properties`.
::::

## 7. Keeping the suite fast: context caching

**Key idea:** Spring caches the application context between test classes with the **same configuration**. Every difference (set of `@MockitoBean`, `@TestPropertySource`, profile, `@Import`) creates a new cache key and a new context startup.

- Gather `@MockitoBean`s in a base class or keep them identical across tests of the same kind.
- Avoid `@DirtiesContext`; it throws the context away and forces a restart. There's usually a cheaper way to clean data.
- Turn on `org.springframework.test.context.cache=DEBUG` logging to see how many contexts were created and the hit rate.
- The cache holds at most 32 contexts by default (`spring.test.context.cache.maxSize`); an evicted context is closed, and a container bound to it may stop too.
- Split groups: unit and slice tests run on every build (`surefire`); integration tests with Testcontainers can move to `failsafe` (`*IT.java`) and run in parallel on CI. A GitHub Actions pipeline that runs both groups with `./mvnw verify`, Testcontainers included, is in [CI/CD for a Spring Boot backend](/en/posts/ci-cd-pipeline-cho-backend).

## 8. Testing changes in Spring Boot 4

**Key idea:** Boot 4 splits test annotations by module and needs a test starter per technology; `@MockBean` is gone. Old test code usually only needs new imports and dependencies.

| Change | Boot 3.x | Boot 4 |
| --- | --- | --- |
| Test starter | one `spring-boot-starter-test` | plus `spring-boot-starter-webmvc-test`, `-data-jpa-test`, `-security-oauth2-resource-server-test`... (they include `starter-test`) |
| Slice package | `org.springframework.boot.test.autoconfigure.web.servlet.WebMvcTest` | `org.springframework.boot.webmvc.test.autoconfigure.WebMvcTest`; `@DataJpaTest` in `...boot.data.jpa.test.autoconfigure` |
| Mock bean | `@MockBean` (deprecated since 3.4) | `@MockitoBean`, `@MockitoSpyBean` (Spring Framework, since 6.2 / Boot 3.4) |
| JUnit | 5 | 6 (Jupiter API unchanged) |
| HTTP test client | `TestRestTemplate`, `WebTestClient` | plus `RestTestClient`; `TestRestTemplate` still exists in its own module |

:::pitfall[@MockitoBean is not "new in Boot 4"]{level=mid}
The course's table says Boot 3 uses `@MockBean` and Boot 4 uses `@MockitoBean`. More precisely: `@MockitoBean` arrived in Spring Framework 6.2 (Boot 3.4), `@MockBean` was deprecated then, and Boot 4 removed it. A Boot 3.4/3.5 project should switch to `@MockitoBean` now, before upgrading. Note that `@MockitoBean` goes on fields of the test class (or `@MockitoBean(types = ...)` at class level), not inside a `@Configuration` the way the old `@MockBean` could.
:::

## Exercises

1. Write a `@WebMvcTest` for the lab's `DELETE /api/v1/users/{id}` proving that when `UserService.delete` throws `IllegalArgumentException`, the API answers 400 with `application/problem+json`. Do you need `@EnableMethodSecurity` in the slice?
2. Redesign the lab's suite so every integration test runs on PostgreSQL via Testcontainers with **one** shared container, and count how many Spring contexts get created.

::::deep[Suggested solutions]
**Exercise 1.** The slice doesn't load `SecurityConfig`, so `@EnableMethodSecurity` isn't active and `@PreAuthorize("hasRole('ADMIN')")` is **ignored**: this test checks error mapping only, not permissions.

```java
@Test
void selfDeleteIs400() throws Exception {
    doThrow(new IllegalArgumentException("You cannot delete your own account"))
            .when(userService).delete(eq(1L), any());
    mvc.perform(delete("/api/v1/users/1").with(jwt()).with(csrf()))
       .andExpect(status().isBadRequest())
       .andExpect(content().contentType(MediaType.APPLICATION_PROBLEM_JSON));
}
```

`jwt()` provides an `Authentication` so the controller gets its `auth` parameter. To check `@PreAuthorize` inside a slice, `@Import` a tiny config with `@EnableMethodSecurity`; but the real permission check is already covered by `AuthFlowIntegrationTest`.

**Exercise 2.** Create `@TestConfiguration(proxyBeanMethods = false) class PostgresConfig` with `@Bean @ServiceConnection PostgreSQLContainer postgres()`; every `@SpringBootTest` shares `@Import(PostgresConfig.class)` and adds no `@MockitoBean` of its own, so there is one context and one container. `@DataJpaTest` is a different configuration and gets its own context (plus a container if it imports this config too). Count contexts with `org.springframework.test.context.cache=DEBUG` logging. This solution was not run, because the Docker engine on the machine was stopped.
::::

## Remember

- Choose between unit, `@WebMvcTest`, `@DataJpaTest` and `@SpringBootTest` by the question you need answered.
- Explain why a slice test doesn't prove authorization rules, and how to test them instead.
- Know why `@DataJpaTest` needs `flush()`/`clear()`, and why with `IDENTITY` a constraint error is thrown at `save`.
- Name three bugs that `@Transactional` on an integration test hides.
- Explain context caching and how to keep a Testcontainers suite fast.

## Interview questions

### Mid

:::interview[How does @WebMvcTest differ from @SpringBootTest?]{level=mid}
**`@WebMvcTest` loads only the web layer (controller, advice, Jackson, validation, security) and mocks the rest; `@SpringBootTest` loads the whole application.**

The slice is fast and pinpoints HTTP-layer bugs. `@SpringBootTest` is slower but checks the real flow through your services, DB and security chain.
:::

:::interview[Why call flush() and clear() in a @DataJpaTest?]{level=mid}
**`flush()` pushes SQL to the DB so real constraints and mappings run; `clear()` empties the persistence context so the next read hits the DB instead of returning the object in memory.**

Without them a test can be green with a wrong mapping, because you just read back the object you saved.
:::

:::interview[What is the difference between @MockitoBean and @Mock?]{level=mid}
**`@Mock` is a plain Mockito mock in a unit test; `@MockitoBean` replaces a bean in the Spring context with a mock.**

Use `@MockitoBean` in slice/integration tests. Each distinct set of `@MockitoBean`s makes Spring build a new context, so use them sparingly.
:::

### Senior

:::interview[Should you put @Transactional on integration tests to roll back data?]{level=senior}
**With MockMvc it works but hides bugs; with `RANDOM_PORT` it does nothing. Important tests should really commit and clean up themselves.**

`@Transactional` on the test keeps a transaction open throughout, hiding `LazyInitializationException`, commit-time errors and `AFTER_COMMIT` listeners. With a real server the request runs on another thread, so nothing is rolled back. Clean data in `@BeforeEach` or use unique data per test instead.
:::

:::interview[The team's Spring Boot test suite takes 15 minutes. How do you investigate?]{level=senior}
**First count how many Spring contexts get created: the context-cache log shows how many startups happen and why.**

- Align `@MockitoBean`s, properties and profiles so classes share a context; remove `@DirtiesContext`.
- One shared Testcontainers container instead of one per class.
- Push logic down to unit tests; move integration tests to `failsafe` and run them in parallel on CI.
:::

:::interview[How do you test authorization in a REST API that uses JWT?]{level=senior}
**With `@SpringBootTest` + MockMvc and real tokens signed by the app's own `JwtEncoder`, through the real filter chain, for users holding exactly the permissions each test needs.**

Cover 401 (no token, broken token, expired), 403 (missing permission, missing role for method security) and 200. A slice test with `jwt()` or `@WithMockUser` proves the controller, not the rules.
:::

:::interview[When do you choose H2, and when Testcontainers?]{level=senior}
**Testcontainers with the production DB for anything touching queries, constraints or locking; H2 only when you need raw speed for simple mappings and accept the dialect risk.**

H2 differs in syntax, date functions, collation and locking behaviour. The cost of Testcontainers is needing Docker and startup time, reduced with a shared container.
:::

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

---

Notes based on Hỏi Dân IT course material, rewritten and extended in my own words.
