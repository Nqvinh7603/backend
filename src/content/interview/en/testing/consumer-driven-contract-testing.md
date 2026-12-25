---
title: "What do contract tests (Pact, Spring Cloud Contract) solve between microservices, and how are they different from integration tests?"
level: senior
access: pro_only
order: 260
subtopic: integration-tests
tier: extended
tags: [contract-testing, pact, spring-cloud-contract, microservices]
posts: [microservices-ranh-gioi-service, ci-cd-pipeline-cho-backend]
related: [wiremock-third-party-api-tests, testcontainers-vs-h2-integration-tests, slow-spring-boot-test-suite, rest-api-versioning-breaking-changes]
quiz:
  question: "The Order team renames the response field `total` to `amount`. All Order tests are green, but Checkout breaks in production. Which test would have caught it?"
  options:
    - "More unit tests for the Order controller"
    - "A contract test: Checkout records the fields it needs, and Order's CI verifies them before deploying"
    - "Raising Order's coverage to 90%"
    - "A weekly E2E suite that starts every service"
  answer: 1
  why: "Order's tests only check what Order believes is right. A contract test brings Checkout's expectations into Order's CI, so renaming a field fails right in the PR. A weekly E2E run finds it too late and too slowly."
  wrong:
    - "Order's unit tests only check what Order believes is right; the rename updates them too and they stay green."
    - "Coverage counts which Order lines ran, not which fields Checkout reads."
    - "It would catch it, but up to a week late; the rename can reach production before the next run."
---

## Short answer

A **contract test** checks that **the provider still returns what the consumer needs**, **without starting the whole system**. The consumer records its expectations (request, fields it reads) as a **contract**; the provider's CI replays that contract before deploying.

```mermaid
sequenceDiagram
  participant C as Checkout (consumer)
  participant B as Pact Broker
  participant O as Order (provider)
  C->>B: publish contract after tests
  O->>B: fetch contracts
  O->>O: run contracts against real code
  O->>B: can-i-deploy?
```

**3 points to say:**

1. Breaking changes fail in the provider's PR.
2. Much faster and steadier than multi-service E2E.
3. It checks the shape of the conversation, not business logic.

## 1. Pact or Spring Cloud Contract?

| | Pact | Spring Cloud Contract |
| --- | --- | --- |
| Who writes the contract | the consumer, from its own tests | usually the provider (Groovy, YAML) |
| Polyglot | yes (JS, Go, Java…) | mostly JVM |
| Blocking deploys | Pact Broker + `can-i-deploy` | stub jar + Stub Runner |

## 2. How is it different from other tests?

- **WireMock**: stubs the consumer writes itself, which can drift from the real API; contracts keep stubs and provider in sync.
- **Integration tests**: one service with a real database and broker.
- **E2E**: every service running, slow and often flaky; keep only a few main flows.

## Follow-up questions

- **The consumer uses 3 of 20 fields?** The contract records only those 3; the provider can add fields and stay green.
- **Contracts for Kafka events?** Pact has message pacts; check the event schema like a response.
- **Trap:** "With contract tests we can drop integration tests." Contracts don't check the provider computes the right answer, only that it returns the right shape.
