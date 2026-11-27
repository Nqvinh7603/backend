---
title: "What does a good unit test look like with AAA and JUnit 5?"
level: junior
access: free
order: 10
tags: [unit-test, junit5]
posts: [unit-test-junit-5-va-mockito]
related: [mock-stub-spy-mockito, test-pyramid-what-to-unit-test]
---

## Short answer

A good unit test checks **one behaviour**, runs fast (milliseconds), is deterministic, independent of other tests, and doesn't touch a DB or network. It follows AAA: Arrange the data and dependencies, Act by calling exactly one action, Assert the outcome. The name describes the behaviour, e.g. `shouldRejectOrder_whenStockIsInsufficient`, so a failure tells the reader immediately what broke.

## Deep dive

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
    @CsvSource({"0, 0", "99999, 99999", "100000, 80000"})
    void discountBoundaries(long input, long expected) { /* ... */ }
}
```

### JUnit 5 vs JUnit 4

| JUnit 4 | JUnit 5 |
|---|---|
| `@Before`, `@BeforeClass` | `@BeforeEach`, `@BeforeAll` |
| `@RunWith(...)`, one runner | `@ExtendWith(...)`, many extensions |
| `@Test(expected = ...)` | `assertThrows(...)` returns the exception for further checks |
| `@Ignore` | `@Disabled` |
| — | `@ParameterizedTest`, `@Nested`, `@DisplayName`, `@Tag` |

JUnit 5 consists of the Platform (runs tests), Jupiter (the new API) and Vintage (runs old JUnit 4 tests). Test classes and methods don't need to be `public`. JUnit 6 (the one Spring Boot 4 uses) keeps the Jupiter API, needs Java 17+, gives all three parts one version number and deprecates Vintage.

### Time-dependent code

Don't call `LocalDateTime.now()` directly. Inject a `java.time.Clock` and use `Clock.fixed(...)` in tests; if time needs to move, use a hand-written clock with `advance(Duration)`. The same applies to UUIDs and random numbers: inject the generator so tests control it.

## Tips & follow-ups

- A test may have several asserts if they check the same behaviour; use `assertAll` or AssertJ `SoftAssertions` to see every failure.
- Follow-up: does TDD mean writing tests first for everything? It fits best for clear business logic and bug fixes (write the reproducing test first); for exploratory code, UI or glue code, be pragmatic.
- **Common misconception:** using `Thread.sleep` to wait for time to pass is fine. It's slow and flaky; control time with a `Clock`, or use Awaitility for async code.
