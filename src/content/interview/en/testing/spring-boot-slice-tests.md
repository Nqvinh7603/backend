---
title: "How do @WebMvcTest and @DataJpaTest differ from @SpringBootTest, and @MockitoBean from @Mock?"
level: mid
access: pro
order: 210
subtopic: integration-tests
tags: [spring-boot, slice-test, mockito]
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
---

## Short answer

**`@SpringBootTest`** builds the **whole** context: complete but slow. A **slice test** loads one layer: **`@WebMvcTest`** for the web layer, **`@DataJpaTest`** for JPA. **`@MockitoBean`** replaces a bean in the context with a mock, while **`@Mock`** is a plain Mockito mock.

```mermaid
flowchart TD
  Q["What are you testing?"] -->|"controller, JSON, security"| W["@WebMvcTest<br/>+ @MockitoBean service"]
  Q -->|"JPA queries, mapping"| D["@DataJpaTest<br/>rollback per test"]
  Q -->|"full flow"| S["@SpringBootTest<br/>slowest"]
  Q -->|"pure logic"| U["@Mock, no context"]
```

**3 points to say:**

1. **`@SpringBootTest`** is complete but slow; a **slice** loads one layer, so it's fast.
2. **`@WebMvcTest`** doesn't load services, so use `@MockitoBean`; **`@DataJpaTest`** rolls back each test, remember **`flush()` + `clear()`**.
3. **`@Mock`** is plain Mockito; **`@MockitoBean`** **replaces a bean in the context**.

## 1. What does each annotation load?

| Annotation | Loads | Doesn't load | Speed |
|---|---|---|---|
| `@SpringBootTest` | Everything | | Slow |
| `@WebMvcTest` | Controllers, filters, advice, Jackson, security, `MockMvc` | Services, repositories | Fast |
| `@DataJpaTest` | JPA, repositories, `DataSource` | Web, services | Fast |

`@MockitoBean` arrived in Spring Boot 3.4 and replaces `@MockBean` (removed in Boot 4).

## 2. What does a `@WebMvcTest` look like?

```java
@WebMvcTest(OrderController.class)
class OrderControllerTest {
    @Autowired MockMvc mvc;
    @MockitoBean OrderService service;

    @Test
    void returns404WhenMissing() throws Exception {
        when(service.find(1L)).thenThrow(new OrderNotFoundException(1L));
        mvc.perform(get("/orders/1").with(jwt().authorities(new SimpleGrantedAuthority("SCOPE_orders.read"))))
           .andExpect(status().isNotFound());
    }
}
```

## 3. Why `flush()` and `clear()` in a `@DataJpaTest`?

Within one transaction, `save` only puts the entity into the persistence context; a later `findById` returns **the same in-memory object** without running SQL. The test passes even with broken mappings or missing constraints.

```java
repo.save(order);
em.flush();      // force the SQL, trigger constraints
em.clear();      // drop the first-level cache
repo.findById(id);   // a real SELECT, exposing mapping and lazy-loading bugs
```

## 4. How do you test authorization with JWTs?

- **In `@WebMvcTest`**: `spring-security-test` with `jwt()` or `@WithMockUser`. Check the matrix: no token → 401, wrong scope/role → 403, correct → 200, another user's resource → 403/404.
- **In integration tests**: issue real tokens (Keycloak via Testcontainers, or a test signing key) to also check signature, `exp` and `aud`.

## Follow-up questions

- **Does `@MockitoBean` slow the suite?** Yes: each distinct combination creates a different context.
- **Need a real server and the full filter chain?** `@SpringBootTest(webEnvironment = RANDOM_PORT)` with `RestTestClient`; Boot 4 no longer creates a `TestRestTemplate` bean automatically, and 4.2 deprecates it.
- **Which DB does `@DataJpaTest` use?** An embedded one by default; for a real DB use `@AutoConfigureTestDatabase(replace = NONE)` with Testcontainers.
- **Trap:** "`@WebMvcTest` loads the real services." It doesn't; without `@MockitoBean` for dependencies the context fails to start.
