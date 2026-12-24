---
title: "How do @WebMvcTest and @DataJpaTest differ from @SpringBootTest, and @MockitoBean from @Mock?"
level: mid
access: pro
order: 210
subtopic: integration-tests
tags: [spring-boot, slice-test, mockito, testcontainers]
posts: [test-spring-boot-slice-va-testcontainers]
related: [testcontainers-vs-h2-integration-tests, slow-spring-boot-test-suite, mock-stub-spy-mockito]
quiz:
  question: "`@WebMvcTest(OrderController.class)` fails because the `OrderService` bean the controller needs is missing. Why, and what is the fix?"
  options:
    - "`@ComponentScan` is missing; add it to the test class"
    - "The web slice does not load services; declare `@MockitoBean OrderService`"
    - "Declare `@Mock OrderService` and the slice will pick that mock up"
    - "`@WebMvcTest` only works together with `@DataJpaTest`"
  answer: 1
  why: "`@WebMvcTest` loads only the web layer, so the service must be replaced with `@MockitoBean` to exist in the context. `@Mock` is a plain Mockito mock that the Spring context never sees."
  wrong:
    - "The slice loads only the web layer on purpose; no scan was forgotten. Pulling in the real service drags in repositories and the DB."
    - "`@Mock` only creates a mock inside the test class; the Spring context never sees it, so the bean is still missing."
    - "The two slices are independent: `@WebMvcTest` runs alone for the web layer, `@DataJpaTest` is for repositories."
---

## Short answer

**`@SpringBootTest`** starts **the whole application**: complete but slow. A **slice test** starts one layer: **`@WebMvcTest`** for controllers, **`@DataJpaTest`** for repositories. **`@MockitoBean`** replaces a Spring bean with a mock.

```mermaid
flowchart TD
  Q["What are you testing?"] -->|"controller, JSON, security"| W["@WebMvcTest<br/>+ @MockitoBean service"]
  Q -->|"JPA queries, mapping"| D["@DataJpaTest<br/>rollback per test"]
  Q -->|"full flow"| S["@SpringBootTest<br/>slowest"]
  Q -->|"pure logic"| U["@Mock, no context"]
```



**3 points to say:**

1. A slice loads little, so it is much faster.
2. `@WebMvcTest` skips services: add `@MockitoBean`.
3. Spring can't see `@Mock`; it can see `@MockitoBean`.

## 1. What does each annotation load?

Like fixing one room: you don't rebuild the whole house (`@SpringBootTest`), you set up just that room (a slice).

| Annotation | Loads | Skips |
|---|---|---|
| `@SpringBootTest` | Everything | |
| `@WebMvcTest` | Controllers, JSON, security, `MockMvc` | Services, repositories |
| `@DataJpaTest` | JPA, repositories | Web, services |

`@MockitoBean` replaces `@MockBean` (removed in Spring Boot 4).

## 2. How do you write a `@WebMvcTest`?

```java
@WebMvcTest(OrderController.class)
class OrderControllerTest {
  @Autowired MockMvc mvc;
  @MockitoBean OrderService service;   // without this line the context won't start
}
```

## 3. Why `flush()` and `clear()` in `@DataJpaTest`?

`findById` right after `save` returns the object from memory without running SQL, so a wrong mapping still passes.

```java
repo.save(order);
em.flush();    // force the SQL, check constraints
em.clear();    // drop the in-memory cache
repo.findById(id);  // a real SELECT
```

## Follow-up questions

- **Does `@MockitoBean` slow things down?** Yes: each different mock combination is a new context to build.
- **Which DB does `@DataJpaTest` use?** An embedded one by default; use Testcontainers for the real DB.
- **Trap:** "`@WebMvcTest` loads the real service." It doesn't; without `@MockitoBean` the context fails to start.
