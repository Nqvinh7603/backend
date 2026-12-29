---
title: "Testing Spring Boot: slice tests, integration tests and Testcontainers"
description: "Every slice test is green, and a regular user can still call the delete-user API. What each kind of Spring Boot test loads, where a green test checks nothing, and how to run a real PostgreSQL with Testcontainers without slowing the suite down."
date: 2026-11-18
area: spring
level: senior
access: pro
kind: practice
series: backend-fundamentals
tags: [spring-boot-test, webmvctest, datajpatest, testcontainers, integration-test, mockmvc]
---

> **Testing in Spring Boot** series: [1. Unit testing with JUnit and Mockito](/en/posts/unit-test-junit-5-va-mockito) · **2. Slice tests and Testcontainers**

:::summary
`@WebMvcTest` can check URLs, status codes and JSON, but it doesn't load your security configuration, so test permissions with `@SpringBootTest`. In a `@DataJpaTest`, call `flush()` and then `clear()` before reading back, and run on the same database as production. When test classes share one configuration, Spring only has to start once.
:::

::::sheet
### @WebMvcTest vs @DataJpaTest vs @SpringBootTest
A **slice test** loads only part of the app, so it is fast. `@SpringBootTest` loads the whole app, so it is slower but can check a full flow.

| Test type | What it checks |
| --- | --- |
| `@WebMvcTest` | URL, status, JSON, validation |
| `@DataJpaTest` | Mapping, queries, constraints |
| `@SpringBootTest` | Whole flow, the app's own security |
| Testcontainers | Real database behaviour |

### Testing controllers with @WebMvcTest and @MockitoBean
`@WebMvcTest` loads the controller, advice, Jackson and validation, and you replace services with `@MockitoBean`. It uses Spring Boot's default security and skips your `SecurityConfig`.

```java
@WebMvcTest(UserController.class)
class UserControllerWebMvcTest {
  @Autowired MockMvc mvc;
  @MockitoBean UserService userService;
  // tests add @WithMockUser
  // and .with(csrf())
}
```

### Testing repositories with @DataJpaTest, flush() and clear()
Call `flush()` so the SQL really runs, then `clear()` to empty the **persistence context**. The next read then comes from the database.

```mermaid
flowchart TD
  A["save(role)"] --> B["flush(): INSERT to DB"]
  B --> C["clear(): drop first-level cache"]
  C --> D["findById: read back from DB"]
  D --> E["assert on real data"]
```

### MockMvc vs RANDOM_PORT
`MockMvc` runs the request on the test thread and starts no server. `RANDOM_PORT` starts a real Tomcat, so it is slower but closer to production.

| | MockMvc | RANDOM_PORT |
| --- | --- | --- |
| Server | None | Real Tomcat |
| Request runs on | Test thread | Server thread |
| Test's `@Transactional` rolls back | Yes | No |

### @Transactional on integration tests hides bugs
The test's transaction stays open from start to end, so it hides bugs production will hit. Important flows should really commit and delete their data in `@BeforeEach`.

- Lazy relations load without `LazyInitializationException`
- Constraint errors raised at commit never show up
- `AFTER_COMMIT` listeners never run
- With `RANDOM_PORT`, the server's writes are not rolled back

### Testcontainers and the Spring context cache
**Testcontainers** runs a real PostgreSQL in Docker, and `@ServiceConnection` gives Boot the connection details. Spring keeps contexts in a **context cache** and reuses one when the configuration is identical.

- Share one container across the whole suite
- Declare the same set of `@MockitoBean`s in every class
- Avoid `@DirtiesContext`, it makes Spring rebuild the context
- Pin the image to `postgres:19` and avoid `latest`

### Remember
- Decide what you need to check, then choose the test type.
- `@WebMvcTest` doesn't prove the authorization rules are right.
- With `IDENTITY` ids, constraint errors appear right at `save()`.
- Boot 4 removed `@MockBean`, so use `@MockitoBean`.
### Interview points
- How does `@WebMvcTest` differ from `@SpringBootTest`? → It loads only the web layer, so you mock services.
- Should integration tests be `@Transactional`? → Not for important flows, because it hides bugs.
- What do you check first in a 15-minute suite? → How many contexts Spring creates.
### Common mistakes
- Forgetting `clear()`, so the test passes with a wrong join table mapping.
- Using H2, so differences in locking and string comparison go unnoticed.
- Letting `@ExceptionHandler(Exception.class)` turn a 403 into a 500.
::::

The delete-user API has `@PreAuthorize("hasRole('ADMIN')")` and a green slice test. In production, a regular user calls it, gets a 200, and the other user really is deleted. An admin who tries to delete themselves gets a 500 where it should be a 400. Both bugs slipped through because no test sent a request the whole way, through the real security, the real controller and the real error handling.

Each kind of Spring Boot test builds only part of the app, so each can only answer one kind of question:

```mermaid
flowchart TD
  A{"What must the test answer?"} -->|"Logic"| U["Unit test, no Spring"]
  A -->|"HTTP layer"| C["@WebMvcTest"]
  A -->|"Repository and SQL"| D["@DataJpaTest + flush/clear"]
  A -->|"Whole flow, authorization"| E["@SpringBootTest + Testcontainers"]
```

## @WebMvcTest skips SecurityConfig, so it can't test permissions

`@WebMvcTest(UserController.class)` builds just the web layer: the controller, `@ControllerAdvice`, JSON conversion and validation. Services aren't there, so you supply fakes with `@MockitoBean`. It is fast, and a good fit for questions like "does a malformed email give a 400".

To be that fast, it skips your `@Configuration` classes, and `SecurityConfig` is one of them. The test runs with Spring Boot's default security. The test has no `@EnableMethodSecurity`, so `@PreAuthorize` has no effect. The test for the delete-user API was green because it never checked permissions.

## Testing authorization with @SpringBootTest and MockMvc

To check permissions you need the whole app. `@SpringBootTest` builds the entire app. Add `@AutoConfigureMockMvc` and requests go through your real security filter chain without opening a port. Sign tokens with the app's own `JwtEncoder`, create users with exactly the permissions you want to check, then call: no token gives 401, a missing permission 403, an admin 204, an admin deleting themselves 400.

The 403 case turns up the most bugs. `@PreAuthorize` throws `AccessDeniedException` once the request has already reached the controller layer, so an `@ExceptionHandler(Exception.class)` catches it too and answers 500.

If you need to check cookies or Tomcat filters, set `webEnvironment = RANDOM_PORT` to get a real server. It is slower, and a few of these are enough.

## Testing repositories with @DataJpaTest, flush and Testcontainers

```java
@DataJpaTest
@Testcontainers(disabledWithoutDocker = true)
class UserRepositoryPostgresTest {
    @Container @ServiceConnection
    static PostgreSQLContainer postgres = new PostgreSQLContainer("postgres:19"); // pinned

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

Take out the `flush` and `clear` line and this test stays green even when the join table mapping is wrong. JPA remembers the object you just saved and hands you the same one, with the role still inside it. `flush()` makes the SQL run, `clear()` drops the old object, and the next read has to rebuild it from the database.

The PostgreSQL here is real: Testcontainers starts it in Docker and stops it when the tests are done. H2 is quicker, but it locks rows and compares strings differently, so some queries pass on H2 and fail in production. `@ServiceConnection` lets Boot take the URL, user and password from the container. Many older posts also add `@AutoConfigureTestDatabase(replace = NONE)`, which you no longer need since Boot 3.4.

With `disabledWithoutDocker = true`, a machine without Docker skips this test instead of failing. That is convenient for someone who has just cloned the code, but on CI keep an eye on the number of skipped tests.

## @Transactional on @SpringBootTest hides bugs at commit

`@DataJpaTest` rolls back after each test. It is so convenient that many people put `@Transactional` on their `@SpringBootTest` as well. The whole test then lives in one long transaction, and it hides common bugs. Reading a lazy relation in the controller works while production throws `LazyInitializationException`, and an `AFTER_COMMIT` listener is never called, since nothing commits. With `RANDOM_PORT` the server runs on another thread, so the test's rollback can't undo what the server wrote.

For the flows that matter, I let them commit and delete the data in `@BeforeEach`.

## Reusing the Spring context to keep the suite fast

Once a context is built, Spring keeps it for the next test class, as long as the configuration is identical. One different `@MockitoBean` is enough to make it build another context, which means starting the app one more time. Share the container too: declare a `@Bean @ServiceConnection` in one `@TestConfiguration` and `@Import` it into the tests that need it.

If you are moving to Spring Boot 4, two things need changing by hand. `@MockBean` is gone and replaced by `@MockitoBean`, and each technology has its own test starter, such as `spring-boot-starter-webmvc-test`.

## Exercises

### Exercise 1: An authorization test in @WebMvcTest gets 200, not 403

An AI writes `@WebMvcTest(UserController.class)` with `@WithMockUser(roles = "USER")`, calls `DELETE /api/v1/users/2`, expects a 403, and notes "authorization tested". The test is red because it gets a 200. The AI suggests adding `@EnableMethodSecurity` to the test. What do you think?

::::deep[Solution to Exercise 1]
Adding it turns the test green, but you have switched on security for that test alone. Whether the real app has it on is still unknown, and your URL rules and the conversion from token to roles haven't been touched.

Keep this slice test for JSON and error codes. Move the permission checks to `@SpringBootTest` with MockMvc, using tokens signed by the app's `JwtEncoder`: a regular user gets 403, an admin 204, an admin deleting themselves 400.
::::

### Exercise 2: A slow suite because Spring creates 14 contexts

Your suite went from 2 minutes to 9. With `org.springframework.test.context.cache=DEBUG` turned on, the log shows 14 contexts for 40 test classes. Each class declares its own `@MockitoBean`s, and three have `@DirtiesContext`. How do you fix it?

::::deep[Solution to Exercise 2]
14 contexts means the app starts 14 times, perhaps with 14 containers. Any difference in `@MockitoBean`, `@TestPropertySource`, profiles or `@Import` makes Spring build a new context, and `@DirtiesContext` makes it discard the one it has.

Move the integration tests under one base class: the same set of `@MockitoBean`s, faking only outside systems, and the same `@Import(PostgresConfig.class)`. Remove `@DirtiesContext` and clean up the data in `@BeforeEach` instead. Aim for one context for `@SpringBootTest` and one for `@DataJpaTest`.

If it is still slow, rename these tests to `*IT.java` so `failsafe` runs them separately, in parallel on CI.
::::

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
