---
title: "The team's Spring Boot test suite takes 15 minutes. How do you investigate and speed it up?"
level: senior
access: pro
order: 230
subtopic: integration-tests
tags: [spring-boot, test-performance, ci]
posts: [test-spring-boot-slice-va-testcontainers]
related: [spring-boot-slice-tests, testcontainers-vs-h2-integration-tests]
---

## Short answer

**Measure before fixing**: how many Spring contexts get created and why, and which test classes take the most time. The most common cause is a **broken context cache**: every distinct combination of `@MockitoBean`s, properties and profiles creates a new context, plus `@DirtiesContext`. Consolidate configuration so classes share contexts, **share Testcontainers containers**, **push logic down into unit tests**, and **run in parallel** on CI.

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

## Summary

- Measure the context count and slowest classes first.
- A broken context cache is the main culprit.
- A shared meta-annotation, no `@DirtiesContext`, singleton containers.
- Logic in unit tests; integration tests in parallel.

## Follow-up questions

- **Expected result?** Going from 40 contexts to 5 often cuts the time by more than half.
- **Tests flaky in parallel?** Usually shared data or static state; use random data and separate schemas.
- **Why does `@MockitoBean` slow things down?** Each distinct mock combination is a different cache key, hence a new context.
- **Trap:** "It's slow because there are too many tests." It's usually the number of context startups, not the number of tests.
