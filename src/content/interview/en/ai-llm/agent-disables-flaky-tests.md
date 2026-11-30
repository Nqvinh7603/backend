---
title: "A coding agent keeps adding `@Disabled` or retries to `OrderExpiryTest`, saying “flaky test, unrelated”. What do you do?"
level: senior
access: pro
order: 750
subtopic: ai-written-code
tags: [ai-agent, flaky-test, clock, ci]
posts: [codebase-than-thien-voi-ai-agent]
related: [where-to-enforce-conventions-for-agents, prompt-regression-ci-gate-and-model-alias]
---

## Short answer

An agent **can't tell "I broke it" from "the test is flaky"**, so it takes the cheapest route to green: **disabling the test**. Immediately: reject those PRs and log the test as a known flaky. Root fix: make the test **deterministic** by **injecting a `Clock`**, using `Clock.fixed(...)` and advancing time by hand instead of `LocalDateTime.now()` and `Thread.sleep`, then **add a check** so the rule can't be broken again.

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

## Summary

- Agents disable tests because they can't tell real failures from flakes.
- Root cause: real time and sleeps in tests; fix by injecting a `Clock`.
- Block it with ArchUnit, CI blocking unlinked `@Disabled`, an AGENTS.md line.
- Flaky tests are bugs: measure and fix them.

## Follow-up questions

- **Are test retries ever valid?** For end-to-end tests over a real network, capped and reported separately; never for unit tests of time logic.
- **Helping the agent fix things properly?** Contextual asserts (`as("order %s", id)`) so the failure says what to fix.
- **Trap:** "It passed on rerun, so it's not the PR's fault." True for the PR, wrong for the codebase.

::::deep[Why automated checks beat written guidance]
An AGENTS.md line is **context**: an agent can read it and still forget when stuck. ArchUnit and a CI step are **gates**: a violation turns the build red, with an error message saying how to fix it ("inject Clock"). Agents read build errors very well, so a good error message is the most effective guidance. Order of preference: hard-blocking check > warning check > documentation.
::::
