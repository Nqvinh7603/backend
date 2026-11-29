---
title: "How do @WebMvcTest and @DataJpaTest differ from @SpringBootTest, and @MockitoBean from @Mock?"
level: mid
access: pro
order: 210
subtopic: integration-tests
tags: [spring-boot, slice-test, mockito]
posts: [test-spring-boot-slice-va-testcontainers]
related: [testcontainers-vs-h2-integration-tests, slow-spring-boot-test-suite, mock-stub-spy-mockito]
---

## Short answer

**`@SpringBootTest`** builds the **whole** application context: complete but slow. **Slice tests** load only a slice: **`@WebMvcTest`** loads controllers, filters, `@ControllerAdvice`, Jackson, security and `MockMvc`, not services/repositories; **`@DataJpaTest`** loads JPA, repositories and the `DataSource`, and **wraps each test in a rolled-back transaction**. **`@Mock`** is a plain Mockito mock; **`@MockitoBean`** **replaces a bean** in the context with a mock.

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

## Summary

- `@SpringBootTest` is complete and slow; slices load a part and are fast.
- `@WebMvcTest` doesn't load services: use `@MockitoBean`.
- `@DataJpaTest` rolls back each test; remember `flush()` + `clear()`.
- `@Mock` is plain Mockito; `@MockitoBean` replaces a bean in the context.

## Follow-up questions

- **Does `@MockitoBean` slow the suite?** Yes: each distinct combination creates a different context.
- **Need a real server and the full filter chain?** `@SpringBootTest(webEnvironment = RANDOM_PORT)` with `RestTestClient`; Boot 4 no longer creates a `TestRestTemplate` bean automatically, and 4.2 deprecates it.
- **Which DB does `@DataJpaTest` use?** An embedded one by default; for a real DB use `@AutoConfigureTestDatabase(replace = NONE)` with Testcontainers.
- **Trap:** "`@WebMvcTest` loads the real services." It doesn't; without `@MockitoBean` for dependencies the context fails to start.
