---
title: "The team's Spring Boot test suite takes 15 minutes. How do you investigate and speed it up?"
level: senior
access: max
order: 250
subtopic: integration-tests
tier: extended
tags: [spring-boot, test-performance, ci, testcontainers]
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
  wrong:
    - "The Spring TestContext framework caches the context and reuses it across methods and classes with the same configuration."
    - "The context cache is always on and keyed by the test class configuration; parallel or serial runs do not matter."
    - "Testcontainers does not force that: with one container shared by the whole suite, classes still share a context."
---

## Short answer

**Measure before fixing**: how many contexts Spring builds and which classes are slowest. The usual culprit is **contexts rebuilt** over and over; fix it by unifying config, sharing containers and moving logic to unit tests.

```mermaid
flowchart TD
  M["Count contexts<br/>and slowest classes"] --> C["Context cache broken?"]
  C -->|"different @MockitoBean, profiles"| G["Shared meta-annotation<br/>drop @DirtiesContext"]
  G --> T["Share one container"]
  T --> U["Logic into unit tests"]
  U --> P["Run in parallel on CI"]
```



**3 points to say:**

1. Measure context count and slowest classes.
2. Different test config creates a new context.
3. Shared containers, parallel runs.

## 1. Why are contexts rebuilt?

Spring caches contexts by configuration. Like a diner with one pot ready: if every customer orders something unusual, a new pot has to be cooked.

- Each different combination of `@MockitoBean`, profile and properties is a new context.
- `@DirtiesContext` forces an immediate rebuild.
- See it with the log `org.springframework.test.context.cache=DEBUG`.

## 2. In what order do you fix it?

1. **One shared meta-annotation** for all integration tests; drop `@DirtiesContext`.
2. **Right layer**: business logic as plain unit tests, controllers with `@WebMvcTest`.
3. **One container for the whole suite**, not one per class.
4. **Run in parallel** on CI, each worker with its own schema.

```java
@SpringBootTest @ActiveProfiles("test") @Import(SharedContainers.class)
@Retention(RUNTIME) @Target(TYPE)
public @interface IntegrationTest {}   // every class shares one context
```

## 3. How do you keep it fast?

- Set a **time budget** for the pipeline.
- Track the **context count** in CI.
- Review test annotations in code review.

## Follow-up questions

- **Typical result?** Going from 40 contexts to 5 often cuts the time by more than half.
- **Flaky when running in parallel?** Usually shared data; use random IDs and separate schemas.
- **Trap:** "It's slow because there are too many tests." It is usually the number of context startups, not the number of tests.
