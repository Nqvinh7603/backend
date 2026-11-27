---
title: "A coding agent keeps adding `@Disabled` or retries to `OrderExpiryTest`, saying “flaky test, unrelated”. What do you do?"
level: senior
access: pro
order: 370
tags: [ai-agent, flaky-test, clock, ci]
posts: [codebase-than-thien-voi-ai-agent]
related: [where-to-enforce-conventions-for-agents, what-is-agents-md, prompt-regression-ci-gate-and-model-alias]
---

## Short answer

An agent can't tell "I broke it" from "the test is flaky", so it picks the cheapest way to green: switching the test off. Right now, reject those PRs and record the test as a known flake. The root fix is making the test deterministic: inject a `Clock`, use `Clock.fixed(...)` and advance time by hand instead of `LocalDateTime.now()` and `Thread.sleep`, then add checks so the rule can't be broken again.

## Deep dive

### Why the test is flaky

It uses the real clock and `Thread.sleep(1000)`. On a busy CI machine one second isn't enough; crossing a minute boundary changes the result. A rerun goes green, so everyone assumes it's unrelated.

### Root fix

```java
class OrderExpiry {
    private final Clock clock;
    OrderExpiry(Clock clock) { this.clock = clock; }
    boolean expired(Order o) { return Instant.now(clock).isAfter(o.expiresAt()); }
}
// test: a MutableClock or Clock.offset(...) to "advance" 15 minutes, no sleeping
```

### Preventing a repeat

| Measure | Level |
| --- | --- |
| An ArchUnit rule banning no-arg `LocalDateTime.now()`, `because("inject Clock")` | automated check |
| A CI step failing PRs that add `@Disabled` without an issue link | hard block |
| An AGENTS.md line: "if an unrelated test is red, report it, don't disable it" | context |
| Tracking the flaky rate in CI and fixing flakes like bugs | process |

### Why it matters more with agents than people

People remember "this test is flaky". An agent opens ten PRs a day and meets the same red test and the same temptation every time. Flaky tests teach agents that disabling a test is a valid way to finish.

## Tips & follow-ups

- Follow-up: "Are retries ever OK?" → for end-to-end tests over a real network, bounded and reported separately; not for unit tests of time logic.
- Mention assertion messages with context (`as("order %s", id)`) so the agent reads the failure and knows what to fix.
- **Common misconception:** "the rerun was green, so it's not the PR's fault". True for the PR, wrong for the codebase.
