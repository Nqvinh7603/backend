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

`@SpringBootTest` starts the whole application, so it is slow. `@WebMvcTest` starts only the web layer and `@DataJpaTest` only the JPA layer. `@MockitoBean` puts a mock into the Spring context, while Spring knows nothing about `@Mock`.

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

## 1. Which beans each test slice annotation loads

To check that `GET /orders/42` returns the right JSON and rejects anonymous users, you need the controller, the JSON converter and security. Starting JPA and connecting to a database adds nothing here, so Spring Boot has an annotation per layer:

| Annotation | Loads | Skips |
|---|---|---|
| `@SpringBootTest` | Everything | |
| `@WebMvcTest` | Controllers, JSON, security, `MockMvc` | Services, repositories |
| `@DataJpaTest` | JPA, repositories | Web, services |

Use slices for single layers and keep a few `@SpringBootTest` classes for flows that run end to end.

## 2. `@WebMvcTest` needs `@MockitoBean` for the service

The controller takes `OrderService` in its constructor, but the web slice doesn't create that bean. `@MockitoBean` creates a mock and places it in the context for Spring to inject. `@Mock` only creates one inside the test class, which suits unit tests that don't use Spring.

```java
@WebMvcTest(OrderController.class)
class OrderControllerTest {
  @Autowired MockMvc mvc;
  @MockitoBean OrderService service;   // without this line the context won't start
}
```

Older code with `@MockBean` has to move to `@MockitoBean`, because Spring Boot 4 removed it.

## 3. `@DataJpaTest` needs `flush()` and `clear()` to read from the database

Right after `save`, `findById` returns the object still held in the persistence context and runs no `SELECT`. A mapping that reads wrongly still passes.

```java
repo.save(order);
em.flush();    // force the SQL, check constraints
em.clear();    // drop the entities held in memory
repo.findById(id);  // a real SELECT
```

## Follow-up questions

- **Does `@MockitoBean` slow the suite down?** Yes. Each different combination of mocks makes Spring build another context.
- **Which DB does `@DataJpaTest` use?** An embedded one by default; add Testcontainers for the real DB.
- **Trap:** Declaring `@Mock OrderService` in a `@WebMvcTest` compiles, but the context fails to start because Spring can't find the bean.
