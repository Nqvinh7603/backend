---
title: "How do you test code that calls LocalDateTime.now() so it doesn't depend on when the test runs?"
level: mid
access: pro
order: 160
subtopic: unit-tests
tier: extended
tags: [clock, java-time, unit-test, flaky-test]
posts: [datetime-timezone-cho-backend, unit-test-junit-5-va-mockito]
related: [junit5-parameterized-tests, unit-test-aaa-junit5, agent-disables-flaky-tests, java-time-vs-legacy-date]
quiz:
  question: "`isExpired()` calls `Instant.now()` inside. The test for \"an order expires after 30 minutes\" is sometimes green, sometimes red. What's the real fix?"
  options:
    - "Add `Thread.sleep(30 * 60 * 1000)` to wait a real 30 minutes"
    - "Mark it `@Disabled`, since time-dependent tests are bad tests"
    - "Inject a `Clock`, call `Instant.now(clock)`; the test uses `Clock.fixed` and moves time"
    - "Rerun the test 3 times and accept one green run"
  answer: 2
  why: "Time is a dependency like the database: inject a `Clock` and the test sets and moves time itself, runs instantly and always gives the same result. Sleeping, disabling or retrying only hides the bug."
  wrong:
    - "Each run takes 30 minutes and the code still reads the real clock, so it stays flaky near the 30-minute mark."
    - "Disabling it drops the check on expiry logic. A time dependency can be fixed; it is no reason to give up the test."
    - "Retries only hide that the test is not deterministic; a real bug also passes if one run happens to be green."
---

## Short answer

Treat **the current time as a dependency**: inject a `java.time.Clock` and call `Instant.now(clock)`. Production uses `Clock.systemUTC()`; tests use **`Clock.fixed(...)`** or a clock you move by hand. Tests run instantly and **give the same result every time**.

```mermaid
flowchart TD
  S["OrderService"] -->|"Instant.now(clock)"| C["Clock"]
  C -->|"production"| P["Clock.systemUTC()"]
  C -->|"test"| T["Clock.fixed / move time"]
```

**3 points to say:**

1. No argument-less `now()` in business logic.
2. The Clock is a Spring bean; tests swap in a fixed one.
3. Never `Thread.sleep` to wait for time to pass.

## 1. How do you write it?

Like a timer in a lab: the scientist turns the dial instead of sitting and waiting.

```java
@Bean Clock clock() { return Clock.systemUTC(); }

boolean isExpired(Order o) {
    return Instant.now(clock).isAfter(o.createdAt().plus(30, MINUTES));
}

var t0 = Instant.parse("2026-12-09T10:00:00Z");
var svc = new OrderService(Clock.fixed(t0.plus(31, MINUTES), ZoneOffset.UTC));
assertTrue(svc.isExpired(orderCreatedAt(t0)));   // always green
```

## 2. Which cases usually break?

- **Boundaries**: is exactly 30 minutes expired? Test 29:59, 30:00 and 30:01.
- **Time zones**: `LocalDate.now(clock)` depends on the clock's zone; fix the zone in tests.
- **Month ends, DST changes**: set the clock to 31 January or the night the clocks change.

## Follow-up questions

- **Need only the instant, not a zone?** Use `InstantSource` (Java 17), narrower than `Clock`.
- **Test needs time to pass?** Write a test clock you advance by hand (`advance(Duration)`).
- **Trap:** "Mock `Instant.now()` with Mockito static mocks." It works but hides the design; injecting a `Clock` is clearer and faster.
