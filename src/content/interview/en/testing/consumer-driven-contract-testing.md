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

A contract test checks that the provider still returns what the consumer needs, without starting the whole system. The consumer records its expectations as a contract, and the provider's CI replays that contract before deploying.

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

1. A change that breaks a consumer fails in the provider's own PR.
2. Faster and steadier than E2E.
3. It checks the shape of requests and responses, not business logic.

## 1. Renaming `total` to `amount` breaks the Checkout service

The Order team's PR renames the field and updates Order's tests along with it. CI is green, so it gets merged. Checkout still reads `total` and fails in production.

With Pact, Checkout's tests produce a contract file: for this request, I need a numeric `total`. Order's CI downloads it from the Pact Broker and runs it against the real code. If `total` is missing, the PR turns red. Before a deploy, `can-i-deploy` asks the Broker whether this version works with the consumers currently running.

## 2. Choosing Pact or Spring Cloud Contract

With several languages (JavaScript, Go, Java), choose Pact; each consumer writes the contract in its own tests. If everything is Spring, Spring Cloud Contract is a neater fit: contracts are written in Groovy or YAML and usually live in the provider's repo. From them it generates provider tests and a stub jar that consumers run with Stub Runner. It has no built-in equivalent of `can-i-deploy`.

## 3. Contract tests next to WireMock, integration tests and E2E

The consumer writes its own WireMock stubs, so they can drift from the real API without anyone noticing; a contract keeps both sides in step. An integration test checks one service with a real database and broker. E2E starts every service, is slow and often flaky; keep a few main flows.

## Follow-up questions

- **What if the consumer uses 3 of 20 fields?** The contract records only those 3, so the provider can add fields and stay green.
- **Can Kafka events have contracts?** Yes, Pact has message pacts, which check an event's content like a response.
- **Trap:** Drop integration tests because you have contracts, and Order can compute the wrong total and stay green. The contract only sees that `total` is a number.
