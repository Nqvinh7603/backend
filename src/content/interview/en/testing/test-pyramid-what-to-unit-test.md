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

**Test pyramid**: many **unit tests** (fast, cheap), fewer **integration tests** (real DB, HTTP), very few **end-to-end** tests (slow). Unit-test **logic with branches**.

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

## 1. What gets a unit test, what gets an integration test?

Like checking a car: each part on the bench (unit), then assembled and driven in the yard (integration).

| Unit test | Integration test |
|---|---|
| Pricing, promotions | SQL queries, entity mapping |
| Order state rules | JSON, security config |
| Complex validation | Transactions, migrations |

A useless test: stub returns X, then assert the result is X.

## 2. Do you mock the payment SDK or `RestTemplate`?

**Not directly**: the API is complex, and a wrong mock still passes.

- Wrap the SDK behind your own interface (`PaymentGateway`); test the service by mocking that interface.
- Test the wrapper (adapter) with **WireMock**: real requests, errors, timeouts.
- Internal services: add **contract tests** (Pact, Spring Cloud Contract).

## 3. Where does TDD fit?

Write a failing test, make it pass, then clean up. It fits best for **business logic** and **bug fixes** (write the test that reproduces the bug first).

## Follow-up questions

- **What is the right ratio?** No fixed number; you want fast feedback you can trust when deploying.
- **Mock cheap dependencies?** No; replace only what is slow or unstable.
- **Trap:** "A unit test is one class with every dependency mocked." A "unit" is one behavior, not one class.
