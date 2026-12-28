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

The test flips because it reads the real clock. Send back the PR that adds `@Disabled`, inject a `Clock` so the test gives one result every time, then let CI block disabled tests.

```mermaid
flowchart TD
  A["Test uses real time, sleep"] --> B["Green, then red"]
  B --> C["Agent disables the test"]
  C -->|"root fix"| D["Inject Clock,<br/>Clock.fixed"]
  D -->|"prevent repeats"| E["ArchUnit + CI gate"]
```

**3 points to say:**

1. Send back a PR that adds `@Disabled`, even if CI is green.
2. Real time and `sleep` make the test flaky.
3. The rule lives in CI; the prompt is a reminder.

## 1. Why agents add `@Disabled` to flaky tests

The agent did the job it was given and also put `@Disabled("flaky, unrelated")` on `OrderExpiryTest`. CI is green, so it is easy to hit merge. The agent was asked to get CI green, and turning the test off was the shortest way there.

Nobody has shown that the failure is unrelated. The test may be flaky, or the expiry logic may really be broken. Send the PR back, take the line out and open the test.

## 2. Inject a `Clock` to remove real time

The old test creates an order, calls `Thread.sleep` and checks the status. The code compares the deadline with `LocalDateTime.now()`, so on a busy CI machine the timing drifts and the test fails. Let the service take a `Clock` from outside:

```java
class OrderService { private final Clock clock; ... LocalDateTime.now(clock) ... }
var clock = Clock.fixed(Instant.parse("2026-01-01T00:00:00Z"), ZoneOffset.UTC);
var service = new OrderService(clock);   // fixed time, the test always gives one result
```

If orders expire after 30 minutes, build a second service with `Clock.offset(clock, Duration.ofMinutes(31))` to check the expired case. Time jumps at once and nothing has to wait.

## 3. Block `@Disabled` and `now()` with CI and ArchUnit

ArchUnit forbids `LocalDateTime.now()` without a `Clock`. A scan step fails any PR that adds `@Disabled` without an issue ID. A line in AGENTS.md still helps the agent write it properly the first time, but the agent can ignore that line, so CI is where it gets stopped.

## Follow-up questions

- **Why is this more worrying with agents?** They open many PRs a day, and tests get disabled one by one without anyone noticing.
- **Can we rerun the test three times?** One lucky green run is enough to pass, so a real expiry bug gets through too.
- **Trap:** Raising `sleep` from 1 to 5 seconds makes the failure rarer and every run four seconds slower, while the cause stays put.
