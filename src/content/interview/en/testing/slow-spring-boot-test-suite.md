---
title: "The team's Spring Boot test suite takes 15 minutes. How do you investigate and speed it up?"
level: senior
access: pro
order: 70
tags: [spring-boot, test-performance, ci]
posts: [test-spring-boot-slice-va-testcontainers]
related: [spring-boot-slice-tests, testcontainers-vs-h2-integration-tests]
---

## Short answer

Measure before fixing: count how many Spring contexts get created and why, and which test classes take the most time. The most common cause is a broken context cache — every distinct combination of `@MockitoBean`s, properties and profiles creates a new context, plus `@DirtiesContext`. Consolidate configuration so classes share contexts, share Testcontainers containers, push logic down into unit tests, and parallelize on CI.

## Deep dive

### Measure

- Enable `logging.level.org.springframework.test.context.cache=DEBUG` to see the context count and cache hits/misses.
- Surefire/Gradle reports: sort classes by duration. Typically 20% of classes take 80% of the time.
- Time a single context startup: 10–20 seconds × 30 contexts is already 5–10 minutes.

### Fix

1. **Standardize contexts**: a few base classes or a meta-annotation (`@IntegrationTest`) with the same `@MockitoBean`s, profile and properties. No ad-hoc `@TestPropertySource` per class.
2. **Remove `@DirtiesContext`**: clean up data between tests instead.
3. **Pick the right layer**: controllers with `@WebMvcTest`, repositories with `@DataJpaTest`; move business logic into plain unit tests without Spring.
4. **Shared Testcontainers**: one container per JVM (singleton), not one per class.
5. **Split and parallelize**: unit tests (`surefire`) on every commit; integration tests (`failsafe`) in parallel forks, each with its own schema; shard by duration on CI.
6. **Faster startup**: `spring.main.lazy-initialization=true` for tests, disable unneeded auto-configuration.

### Keep it under control

Set a time budget for the pipeline, track the context count in CI, and review test annotations in code review.

## Tips & follow-ups

- Quote a concrete outcome: going from 40 contexts to 5 often cuts more than half the time.
- Follow-up: tests become flaky in parallel? Usually shared data or static state; use random data and separate schemas.
- **Common misconception:** it's slow because there are too many tests. It's usually the number of context startups, not the number of tests.
