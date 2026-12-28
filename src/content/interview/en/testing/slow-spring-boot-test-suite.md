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

Measure before fixing. The usual cause is Spring rebuilding contexts again and again. Unify the test configuration, share containers, and move logic to unit tests.

```mermaid
flowchart TD
  M["Count contexts<br/>and slowest classes"] --> C["Context cache broken?"]
  C -->|"different @MockitoBean, profiles"| G["Shared meta-annotation<br/>drop @DirtiesContext"]
  G --> T["Share one container"]
  T --> U["Logic into unit tests"]
  U --> P["Run in parallel on CI"]
```

**3 points to say:**

1. Count contexts and find the slowest classes before changing anything.
2. Every different test configuration creates a new context.
3. Share containers first, then run in parallel.

## 1. Counting the contexts Spring builds

Turn on the log `org.springframework.test.context.cache=DEBUG` and run the whole suite again. It prints how often a context was reused and how often a new one was built. Suppose there are 40 builds at 15 seconds each: startup alone takes 10 of the 15 minutes.

Spring keeps a context and shares it between classes whose configuration is identical. If one class adds a `@MockitoBean` and another changes a property or profile, each gets a new context. `@DirtiesContext` throws the current one away, so the next class has to build it again.

## 2. Putting the configuration in one `@IntegrationTest` annotation

```java
@SpringBootTest @ActiveProfiles("test") @Import(SharedContainers.class)
@Retention(RUNTIME) @Target(TYPE)
public @interface IntegrationTest {}   // every class shares one context
```

Work in this order and measure after each step:

1. Use this annotation on every integration test, drop `@DirtiesContext` and avoid per-class `@MockitoBean`.
2. Share one container across the whole suite.
3. Move business logic to unit tests without Spring, and test controllers with `@WebMvcTest`.
4. Run in parallel with several test processes, each with its own schema.

At the same 15 seconds each, going from 40 contexts to 5 takes startup from 10 minutes to 75 seconds.

## 3. Keeping the context count down on CI

Set a time limit for the pipeline and record the context count after each run. In review, when a new test has a `@MockitoBean` or `@TestPropertySource`, ask whether it's needed, since each one can add a context.

## Follow-up questions

- **Tests turn flaky in parallel?** Usually they share data. Give each test random IDs and each process its own schema.
- **Why not one container per class?** Every container has to start and run the migrations from scratch.
- **Trap:** Deleting tests because there seem to be too many costs you coverage, and the suite stays slow if it still builds 40 contexts.
