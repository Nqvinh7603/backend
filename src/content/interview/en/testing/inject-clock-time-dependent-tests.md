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

Treat the current time as a dependency: inject a `Clock` into the class and call `Instant.now(clock)`. Production uses `Clock.systemUTC()`, tests use `Clock.fixed(...)`, so the result is the same whenever they run.

```mermaid
flowchart TD
  S["OrderService"] -->|"Instant.now(clock)"| C["Clock"]
  C -->|"production"| P["Clock.systemUTC()"]
  C -->|"test"| T["Clock.fixed / move time"]
```

**3 points to say:**

1. Business code never calls `now()` without an argument.
2. The `Clock` is a Spring bean, so tests can replace it.
3. Never use `Thread.sleep` to wait for time to pass.

## 1. Testing a 30-minute order expiry with `Clock.fixed`

An order created at 10:00 has expired once it's past 10:30. If `isExpired` reads the machine's clock, the test has to wait half an hour or backdate the order, and near the limit the result depends on how fast the machine is. When the service takes a `Clock`, the test just sets the time to 10:31:

```java
@Bean Clock clock() { return Clock.systemUTC(); }

boolean isExpired(Order o) {
    return Instant.now(clock).isAfter(o.createdAt().plus(30, MINUTES));
}

var t0 = Instant.parse("2026-12-09T10:00:00Z");
var svc = new OrderService(Clock.fixed(t0.plus(31, MINUTES), ZoneOffset.UTC));
assertTrue(svc.isExpired(orderCreatedAt(t0)));   // always green
```

## 2. The exact 30-minute mark and the `Clock`'s time zone

`isAfter` returns `false` when the two instants are equal, so an order at exactly 30:00 is still valid. Write three tests, at 29:59, 30:00 and 30:01, so that anyone who changes the comparison gets a red test.

`LocalDate.now(clock)` also depends on the clock's zone. At 18:00 UTC on 9 December it is already 1 a.m. on 10 December in Vietnam, so one instant gives two different dates. State the zone explicitly in tests. Two more dates are worth trying: 31 January, when code adds a month, and the night the clocks change, if you have customers in a country with DST.

## Follow-up questions

- **Need only the instant, not a zone?** Use `InstantSource` (Java 17), which is narrower than `Clock`.
- **What if time has to pass during the test?** Write a test clock with an `advance(Duration)` method and move it yourself.
- **Trap:** Mockito can mock the static `Instant.now()`, but the class still hides its dependency on time and every test has to repeat the mock. Injecting a `Clock` is clearer and runs faster.
