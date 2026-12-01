---
title: "The team's Spring Boot test suite takes 15 minutes. How do you investigate and speed it up?"
level: senior
access: pro
order: 230
subtopic: integration-tests
tags: [spring-boot, test-performance, ci]
posts: [test-spring-boot-slice-va-testcontainers]
related: [spring-boot-slice-tests, testcontainers-vs-h2-integration-tests]
quiz:
  question: "The test log shows the Spring context being rebuilt more than 40 times. What is the most common cause?"
  options:
    - "Classes differ in `@MockitoBean`, properties or profiles"
    - "JUnit 5 rebuilds the context for every test method"
    - "Spring caches contexts only when tests run in parallel"
    - "Testcontainers forces one context per test class"
  answer: 0
  why: "Spring caches contexts by configuration; each different mix of mocks, properties and profiles (or `@DirtiesContext`) is a new context. Consolidate into one shared meta-annotation so classes reuse the same context."
---

## Short answer

**Measure before fixing**: how many Spring contexts are created and why, which classes are slowest. The usual culprit is a **broken context cache**; fix it by consolidating config, **sharing containers**, **pushing logic down to unit tests** and **running in parallel**.

```mermaid
flowchart TD
  M["Count contexts<br/>and slowest classes"] --> C["Context cache broken?"]
  C -->|"different @MockitoBean, profiles"| G["Shared meta-annotation<br/>drop @DirtiesContext"]
  G --> T["Share one container"]
  T --> U["Logic into unit tests"]
  U --> P["Run in parallel on CI"]
```

**3 points to say:**

1. **Measure first**: number of contexts created and which test classes take the most time.
2. Every distinct combination of `@MockitoBean`, properties and profiles creates a **new context**; consolidate with a **shared meta-annotation** and drop **`@DirtiesContext`**.
3. A **singleton container** for Testcontainers, logic pushed into **unit tests**, integration tests **run in parallel**.

## 1. How do you measure?

- **Context cache logging**: `logging.level.org.springframework.test.context.cache=DEBUG` shows the context count and cache hits/misses.
- **Surefire/Gradle reports**: sort classes by duration; typically 20% of classes take 80% of the time.
- **Back-of-envelope**: 10–20 seconds of startup × 30 contexts is already 5–10 minutes.

## 2. In what order do you fix it?

1. **Standardize contexts**: a few base classes or a meta-annotation (`@IntegrationTest`) with the same `@MockitoBean`s, profiles and properties. No ad hoc `@TestPropertySource` per class.
2. **Drop `@DirtiesContext`**: clean data between tests instead of rebuilding the context.
3. **Right layer**: controllers with `@WebMvcTest`, repositories with `@DataJpaTest`; business logic as plain unit tests without Spring.
4. **Shared Testcontainers**: one container per JVM (singleton), not one per class.
5. **Split and parallelize**: unit tests (Surefire) on every commit; integration tests (Failsafe) across forks, each with its own schema; shard on CI by duration.
6. **Faster startup**: `spring.main.lazy-initialization=true` for tests, turn off unneeded auto-configuration.

```java
@Target(TYPE) @Retention(RUNTIME)
@SpringBootTest @ActiveProfiles("test") @Import(SharedContainers.class)
public @interface IntegrationTest {}   // every class shares one context
```

## 3. Keeping it fast?

- **A time budget** for the pipeline.
- **Track the context count** in CI.
- **Review test annotations** in code review.

## Follow-up questions

- **Expected result?** Going from 40 contexts to 5 often cuts the time by more than half.
- **Tests flaky in parallel?** Usually shared data or static state; use random data and separate schemas.
- **Why does `@MockitoBean` slow things down?** Each distinct mock combination is a different cache key, hence a new context.
- **Trap:** "It's slow because there are too many tests." It's usually the number of context startups, not the number of tests.
