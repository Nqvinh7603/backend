---
title: "What does a good unit test look like with AAA and JUnit 5?"
level: junior
access: free
order: 120
subtopic: unit-tests
tags: [unit-test, junit5]
posts: [unit-test-junit-5-va-mockito]
related: [mock-stub-spy-mockito, test-pyramid-what-to-unit-test]
quiz:
  question: "A method checks coupon expiry by calling `LocalDate.now()` internally. How do you write a deterministic unit test?"
  options:
    - "Only run the test on a fixed date in CI"
    - "Use `Thread.sleep` until the coupon expires"
    - "Inject a `Clock`; pass `Clock.fixed(...)` in the test"
    - "Wrap the assertion in a retry to ignore flaky results"
  answer: 2
  why: "Injecting a `Clock` makes the code read time from a source the test controls, so the result is always the same. Depending on the run date or retrying only hides a non-deterministic test."
  wrong:
    - "The test still depends on the real date: on a dev machine or another day it gives a different result."
    - "Coupon expiry is measured in days, so waiting is not possible, and the code still reads the real clock."
    - "A retry on the same day gives the same result; it only hides that the test depends on the run date."
---

## Short answer

A good unit test checks one behavior, runs fast, gives the same result every time, and never touches a DB or the network. Write it in AAA order: prepare, call, check.

```mermaid
flowchart TD
  A["Arrange<br/>data, dependencies"] --> B["Act<br/>one action"]
  B --> C["Assert<br/>check the result"]
  C --> N["Test name describes behavior"]
```



**3 points to say:**

1. One behavior, fast, independent of other tests.
2. Arrange, Act, Assert; the name states the behavior.
3. Time and randomness: inject a `Clock`.

## 1. Writing a test as Arrange, Act, Assert

The shop takes 20% off on November 27. This test places itself on that day, puts one 100,000 item in the cart and expects a total of 80,000. The last three lines are the three As.

```java
var service = new PricingService(Clock.fixed(Instant.parse("2026-11-27T10:00:00Z"), ZoneOffset.UTC));
var cart = new Cart(List.of(new Item("A", 100_000)));  // Arrange
long total = service.total(cart);                       // Act
assertThat(total).isEqualTo(80_000);                    // Assert
```

## 2. A test that depends on today's date fails by itself

If `PricingService` calls `LocalDate.now()` itself, the sale is over on November 28 and the test fails though no code changed. Let the service take a `java.time.Clock` in its constructor, pass `Clock.systemUTC()` in production and `Clock.fixed(...)` in the test. Do the same for UUIDs and random numbers: hand the source in from outside.

## 3. Moving JUnit 4 tests to JUnit 5 and 6

Moving old tests over is mostly a matter of new names:

| JUnit 4 | JUnit 5 and 6 |
|---|---|
| `@Before` | `@BeforeEach` |
| `@Test(expected = ...)` | `assertThrows(...)` |
| `@RunWith` | `@ExtendWith` |

To run one test with many data sets, use `@ParameterizedTest`.

## Follow-up questions

- **Several asserts in one test?** Fine if they check one behavior; use `assertAll` to see every failure.
- **Which JUnit does Spring Boot 4 use?** JUnit 6, same Jupiter API, needs Java 17+.
- **Trap:** Waiting with `Thread.sleep(2000)` wastes two seconds on a fast machine and still fails on a slow one. Control time with a `Clock`.
