---
title: "A coding agent keeps adding `@Disabled` or retries to `OrderExpiryTest`, saying “flaky test, unrelated”. What do you do?"
level: senior
access: pro_only
order: 760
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
  wrong:
    - "Retries make CI less red, but the test still reads the real clock; a real expiry bug passes on one lucky run."
    - "Longer sleeps slow the test, and on a CI slower than planned it still fails, since real time is out of your control."
    - "It fails because it depends on real time, which is fixable. Disabling it throws away the check on expiry logic."
---

## Short answer

An agent **can't tell a real failure from a flaky test**, so it takes the cheapest path: **disabling the test**. The real fix is making the test **deterministic by injecting a `Clock`**, then adding **an automated check** that forbids disabling tests.

```mermaid
flowchart TD
  A["Test uses real time, sleep"] --> B["Green, then red"]
  B --> C["Agent disables the test"]
  C -->|"root fix"| D["Inject Clock,<br/>Clock.fixed"]
  D -->|"prevent repeats"| E["ArchUnit + CI gate"]
```

**3 points to say:**

1. Reject PRs that add `@Disabled`.
2. Real time and `sleep` cause the flakiness.
3. The rule must live in CI, not just the prompt.

## 1. Why is the test flaky?

Like agreeing to "meet when the rain stops": some days it stops early, some days late, so every time is different. A test using `LocalDateTime.now()` and `Thread.sleep` depends on real time and machine speed, so it flips between green and red.

## 2. How do you fix the root cause?

```java
class OrderService { private final Clock clock; ... LocalDateTime.now(clock) ... }
var clock = Clock.fixed(Instant.parse("2026-01-01T00:00:00Z"), ZoneOffset.UTC);
var service = new OrderService(clock);   // fixed time, the test always gives one result
```

## 3. What stops it happening again?

- ArchUnit forbids `LocalDateTime.now()` without a `Clock`.
- CI blocks `@Disabled` without an issue ID.
- A line in AGENTS.md, but that's only a reminder; CI is the real gate.

## Follow-up questions

- **Why is it worse with agents?** Agents are fast, open many PRs, and disable tests in bulk unnoticed.
- **Can you just retry flaky tests?** That only hides failures, sometimes a real bug.
- **Trap:** "A longer `sleep` fixes flakiness." It only makes it rarer; the test still depends on machine speed.
