---
title: "How do @WebMvcTest and @DataJpaTest differ from @SpringBootTest, and @MockitoBean from @Mock?"
level: mid
access: pro
order: 40
tags: [spring-boot, slice-test, mockito]
posts: [test-spring-boot-slice-va-testcontainers]
related: [testcontainers-vs-h2-integration-tests, slow-spring-boot-test-suite, mock-stub-spy-mockito]
---

## Short answer

`@SpringBootTest` boots the entire application context — complete but slow. Slice tests load one layer: `@WebMvcTest` loads controllers, filters, `@ControllerAdvice`, Jackson, security and `MockMvc`, but no services or repositories; `@DataJpaTest` loads JPA, repositories and a `DataSource`, wrapping each test in a rolled-back transaction. `@Mock` creates a plain Mockito mock with nothing to do with Spring; `@MockitoBean` (Spring Boot 3.4+, replacing `@MockBean`) **replaces a bean** in the context with a mock.

## Deep dive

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

### Why flush() and clear() in @DataJpaTest

Within one transaction, `save` only puts the entity into the persistence context; a following `findById` returns **the same in-memory object** without running SQL. The test passes even with a wrong column mapping, a missing constraint or a broken query. `entityManager.flush()` forces the SQL to the DB (triggering constraints), and `clear()` empties the first-level cache so the next read really does a `SELECT` and rebuilds the entity — that's how you catch mapping and lazy-loading bugs.

### Testing authorization with JWT

- In `@WebMvcTest`: use `spring-security-test` with `jwt()` or `@WithMockUser` to fake the principal and check the matrix: no token → 401, wrong scope/role → 403, correct → 200, and accessing another user's resource → 403/404.
- In integration tests: issue real tokens (Keycloak via Testcontainers, or a test-only signing key) to also verify signature, `exp` and `aud` checks.

## Tips & follow-ups

- Point out that each distinct combination of `@MockitoBean`s creates a separate context, slowing the whole suite.
- Follow-up: test a controller with `@SpringBootTest(webEnvironment = RANDOM_PORT)` + `RestTestClient` (Spring Boot 4 no longer provides a `TestRestTemplate` bean, and 4.2 deprecates it) when you need a real server and the full filter chain.
- **Common misconception:** `@WebMvcTest` loads the real services. It doesn't; without a `@MockitoBean` for each dependency the context fails to start.
