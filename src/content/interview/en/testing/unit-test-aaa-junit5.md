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
---

## Short answer

A good unit test checks **one behavior**, runs fast, is **deterministic**, independent, and never touches the DB or network. Structure it as **AAA**: **Arrange** the setup, **Act** with exactly one action, **Assert** the result.

```mermaid
flowchart TD
  A["Arrange<br/>data, dependencies"] --> B["Act<br/>one action"]
  B --> C["Assert<br/>check the result"]
  C --> N["Test name describes behavior"]
```

**3 points to say:**

1. One **behavior**, fast (milliseconds), **deterministic**, independent of other tests.
2. **Arrange, Act, Assert**; the name describes the behavior, e.g. `shouldRejectOrder_whenStockIsInsufficient`.
3. Time and randomness: **inject a `Clock`** or a generator so the test always gives the same result.

## 1. What does an AAA test look like?

```java
class PricingServiceTest {
    Clock clock = Clock.fixed(Instant.parse("2026-11-27T10:00:00Z"), ZoneOffset.UTC);
    PricingService service = new PricingService(clock);

    @Test
    void appliesBlackFridayDiscount() {
        var cart = new Cart(List.of(new Item("A", 100_000)));   // Arrange
        long total = service.total(cart);                       // Act
        assertThat(total).isEqualTo(80_000);                    // Assert
    }

    @ParameterizedTest
    @CsvSource({"0, 0", "99999, 99999", "100000, 80000"})      // boundary values
    void discountBoundaries(long input, long expected) { /* ... */ }
}
```

## 2. How does JUnit 5 differ from JUnit 4?

| JUnit 4 | JUnit 5 |
|---|---|
| `@Before`, `@BeforeClass` | `@BeforeEach`, `@BeforeAll` |
| `@RunWith(...)`, one runner | `@ExtendWith(...)`, many extensions |
| `@Test(expected = ...)` | `assertThrows(...)` returns the exception for further checks |
| `@Ignore` | `@Disabled` |
| | `@ParameterizedTest`, `@Nested`, `@DisplayName`, `@Tag` |

JUnit 5 consists of the **Platform** (runs tests), **Jupiter** (the new API) and **Vintage** (runs old JUnit 4 tests). Test classes and methods don't need to be `public`.

## 3. How do you test time-dependent code?

- Don't call `LocalDateTime.now()` directly; **inject a `java.time.Clock`** and use `Clock.fixed(...)` in tests.
- For time that moves: a custom clock with `advance(Duration)`.
- Same for **UUIDs and random numbers**: inject the generator.

## Follow-up questions

- **Several asserts in one test?** Fine if they check one behavior; use `assertAll` or AssertJ `SoftAssertions` to see every failure.
- **What does JUnit 6 change?** Spring Boot 4 uses JUnit 6: the Jupiter API is unchanged, Java 17+ is required, all parts share one version number, and Vintage is deprecated.
- **Does TDD mean writing tests first for everything?** It fits clear business logic and bug fixes best; be flexible with exploratory or glue code.
- **Trap:** "Using `Thread.sleep` to wait is fine." It's slow and flaky; control time with a `Clock`, or use Awaitility for async code.
