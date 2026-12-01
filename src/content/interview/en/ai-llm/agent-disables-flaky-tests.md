---
title: "A coding agent keeps adding `@Disabled` or retries to `OrderExpiryTest`, saying “flaky test, unrelated”. What do you do?"
level: senior
access: pro
order: 750
subtopic: ai-written-code
tags: [ai-agent, flaky-test, clock, ci]
posts: [codebase-than-thien-voi-ai-agent]
related: [where-to-enforce-conventions-for-agents, prompt-regression-ci-gate-and-model-alias]
quiz:
  question: "`OrderExpiryTest` uses `LocalDateTime.now()` and `Thread.sleep` and passes only sometimes; the agent keeps adding `@Disabled`. What is the root fix?"
  options:
    - "Inject a `Clock`; tests use `Clock.fixed(...)` and move time by hand"
    - "Add 3 retries to the test so CI turns red less randomly"
    - "Increase the `Thread.sleep` duration so the test always waits long enough"
    - "Accept `@Disabled`, since a flaky test is unrelated to the change"
  answer: 0
  why: "The test is flaky because it depends on real time; injecting a `Clock` makes it deterministic. Retries or longer sleeps only hide the failure, which may be a real bug."
---

## Short answer

The agent **can't tell a real failure from a flaky test**, so it takes the cheapest path to green: **disabling the test**. The root fix is making tests **deterministic** by **injecting a `Clock`**, then **adding automated checks** so nobody can disable tests again.

```mermaid
flowchart TD
  A["Test uses real time, sleep"] --> B["Green, then red"]
  B --> C["Agent disables the test"]
  C -->|"root fix"| D["Inject Clock,<br/>Clock.fixed"]
  D -->|"prevent repeats"| E["ArchUnit + CI gate"]
```

**3 points to say:**

1. Right away: **reject PRs that disable tests**, record the test in the **known-flaky list**; a flaky test is a bug, measure and fix it.
2. The root cause is **real time and `Thread.sleep`**: inject a **`Clock`**, use `Clock.fixed(...)` and advance time by hand.
3. Block it with **automated gates**: ArchUnit bans `LocalDateTime.now()`, CI rejects `@Disabled` without an issue, plus an AGENTS.md line.

## 1. Why is the test flaky?

- It uses **the real clock** and `Thread.sleep(1000)`.
- On a busy CI machine one second isn't enough; crossing **a minute boundary** changes the result.
- A rerun goes green, so everyone assumes it's unrelated.

## 2. What's the root fix?

```java
class OrderExpiry {
    private final Clock clock;
    OrderExpiry(Clock clock) { this.clock = clock; }
    boolean expired(Order o) { return Instant.now(clock).isAfter(o.expiresAt()); }
}
// test: a MutableClock or Clock.offset(...) to "advance" 15 minutes, no sleeping
```

## 3. How do you stop it recurring?

| Measure | Level |
|---|---|
| ArchUnit bans no-arg `LocalDateTime.now()`, `because("inject Clock")` | Automated check |
| CI fails when a PR adds `@Disabled` without an issue link | Hard block |
| AGENTS.md: "unrelated red test: report it, don't disable it" | Context |
| Track the CI flaky rate and fix flakes as bugs | Process |

## 4. Why is it worse with agents than with people?

- People **remember** "this test is flaky".
- An agent opens **ten PRs a day**, each time meeting the same red test and the same temptation.
- Flaky tests **teach the agent** that disabling tests is a valid way to finish.

## Follow-up questions

- **Are test retries ever valid?** For end-to-end tests over a real network, capped and reported separately; never for unit tests of time logic.
- **Helping the agent fix things properly?** Contextual asserts (`as("order %s", id)`) so the failure says what to fix.
- **Trap:** "It passed on rerun, so it's not the PR's fault." True for the PR, wrong for the codebase.

::::deep[Why automated checks beat written guidance]
An AGENTS.md line is **context**: an agent can read it and still forget when stuck. ArchUnit and a CI step are **gates**: a violation turns the build red, with an error message saying how to fix it ("inject Clock"). Agents read build errors very well, so a good error message is the most effective guidance. Order of preference: hard-blocking check > warning check > documentation.
::::
