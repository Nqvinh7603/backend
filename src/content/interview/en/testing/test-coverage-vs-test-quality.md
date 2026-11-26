---
title: "The team has 85% coverage but bugs still slip through. How do you assess the test suite?"
level: senior
access: pro
order: 60
tags: [coverage, mutation-testing, test-quality]
posts: [unit-test-junit-5-va-mockito]
related: [test-pyramid-what-to-unit-test, mock-stub-spy-mockito]
---

## Short answer

Coverage only tells you which lines **were executed**, not which behaviours **were checked**. I start from the escaped bugs themselves: are they in logic (missing cases in unit tests) or in wiring (missing integration tests against a real DB/HTTP)? Then I measure with mutation testing (PIT) on the critical packages and read the surviving mutants to see which assertions are missing.

## Deep dive

### Analyse the escaped bugs

Tabulate the last 10–20 bugs: which layer, what kind, which test should have caught it. Typical findings:

- Integration bugs: a query wrong on real PostgreSQL, JSON serialization, security config, timeouts — while unit tests mock all of these away.
- Edge cases: null, empty lists, time zones, money rounding, concurrency.
- Misunderstood requirements: tests confirm what the code does, not what the business needs.

### Signs of weak tests in the code

- Tests with no assertion, or only `assertNotNull`.
- "Mirror" tests: stub returns X, assert the result is X.
- Happy path only; long-standing `@Disabled`; flaky tests retried until green.
- All `verify` against the implementation, so a small refactor breaks dozens of tests.

### Mutation testing

PIT mutates the code (turns `>` into `>=`, removes calls, returns `null`) and runs the tests; a **surviving** mutant means no test noticed the change. Run it on a few core packages (pricing, payment) because it's slow, or only on code changed in the PR.

### Change the goal

From "% coverage" to: every bug fix comes with a reproducing test first; critical business logic keeps a stable mutation score; every outbound adapter has an integration test; track the escaped-bug rate and the flaky-test rate.

## Tips & follow-ups

- Mention that branch coverage is more useful than line coverage, but still says nothing about assertion quality.
- A hard coverage gate tends to make teams write tests to hit the number; use it only as an alarm on sudden drops.
- **Common misconception:** high coverage means safety. A test that calls a method without asserting anything still gives that method 100% coverage.
