---
title: "What is the test pyramid, when should you unit-test a method, and when should you mock external dependencies?"
level: junior
access: free
order: 110
subtopic: unit-tests
tags: [test-pyramid, unit-test, integration-test]
posts: [unit-test-junit-5-va-mockito]
related: [mock-stub-spy-mockito, testcontainers-vs-h2-integration-tests, test-coverage-vs-test-quality]
quiz:
  question: "A service calls a third-party payment SDK. Following don't mock what you don't own, how do you test it?"
  options:
    - "Mock the SDK classes directly in every one of your unit tests"
    - "Call the provider's real sandbox from every unit test"
    - "Skip it, since the third party already tests its own SDK"
    - "Wrap the SDK in your own interface; test the adapter via WireMock"
  answer: 3
  why: "Mocking the SDK directly only checks your assumptions about it and breaks when the SDK changes. Behind your own interface, business logic mocks that interface, while the adapter is tested over real HTTP with WireMock or contract tests."
  wrong:
    - "Mocking SDK classes only tests your assumptions about it, and the tests break in bulk whenever the SDK changes its API."
    - "Unit tests must not touch the network: a sandbox is slow, sometimes flaky, and cannot produce errors on demand."
    - "They test their SDK, not how your code calls it or handles the errors it returns."
---

## Short answer

The test pyramid splits your tests by speed and cost. Unit-test logic with branches, and mock only dependencies that are slow or unstable.

```mermaid
flowchart TD
  E["E2E: very few<br/>slow, flaky"] --> I["Integration: fewer<br/>real DB, HTTP"]
  I --> U["Unit: the most<br/>fast, cheap"]
  X["Payment SDK, RestTemplate"] -->|"don't mock directly"| W["Wrap behind interface<br/>WireMock, contract test"]
```

**3 points to say:**

1. Many unit, fewer integration, very few E2E.
2. Business logic: unit tests; queries and mapping: integration tests.
3. Don't mock what you don't own: wrap it behind an interface.

## 1. Choosing a unit or integration test by the kind of bug

A promotion function can get a comparison wrong or apply codes in the wrong order. Calling it with a few inputs exposes those bugs, so a unit test is enough. The same goes for order state rules and complex validation.

A wrong column name in SQL is different, because only a real database will complain. Queries, mapping, migrations and transactions therefore need integration tests. So do JSON and security, where the mistakes sit in framework configuration.

One kind of unit test should be deleted: a stub returns X, then the test asserts the result is X. It runs none of your logic.

## 2. Wrapping the payment SDK behind your own interface

Mocking SDK classes or `RestTemplate` directly means guessing what they return. If the guess is wrong, the test still passes. Create a `PaymentGateway` interface with only the methods you need and test the service with a mock of that.

The class that calls the real SDK (the adapter) is tested against WireMock, a fake HTTP server that can also return errors and timeouts. If the other side is an internal service, add contract tests (Pact, Spring Cloud Contract) so both teams find out when the API drifts.

## 3. TDD suits business logic and bug fixes

TDD means writing a failing test, writing code to make it pass, then cleaning up. It works well for a pricing formula. For a bug, write the test that reproduces it first.

## Follow-up questions

- **What is the right ratio?** There is no fixed number; the suite should run fast and be trustworthy enough to deploy on.
- **Should cheap dependencies be mocked?** No, use the real object.
- **Trap:** Many people take "unit" to mean one class and mock everything around it. A unit is one behavior, and that behavior can span several classes.
