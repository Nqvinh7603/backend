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
---

## Short answer

**Test pyramid**: **many unit tests** (fast, pinpoint failures), **fewer integration tests** (real wiring), **very few end-to-end** (slow, flaky). Unit tests pay off for **branching logic**; for a method that only moves data, an integration test is worth more.

```mermaid
flowchart TD
  E["E2E: very few<br/>slow, flaky"] --> I["Integration: fewer<br/>real DB, HTTP"]
  I --> U["Unit: the most<br/>fast, cheap"]
  X["Payment SDK, RestTemplate"] -->|"don't mock directly"| W["Wrap behind interface<br/>WireMock, contract test"]
```

**3 points to say:**

1. **Many unit, fewer integration, very few E2E**.
2. Unit tests for **branching logic** (pricing, business rules); wiring (queries, mapping) gets **integration tests**.
3. **Don't mock what you don't own**: wrap it behind an interface; test external adapters with **WireMock** or contract tests.

## 1. What deserves a unit test, and what an integration test?

| Unit test | Integration test |
|---|---|
| Pricing, promotions, fees | JPA/SQL queries, entity mapping |
| Order state machines | Security config, JSON serialization |
| Complex validation | Transactions, locks, migrations |
| Algorithms, parsers | HTTP clients with real timeouts/retries |

Signs of a useless unit test: a **"mirror" test** (`when(repo.find).thenReturn(x)` then `assertEquals(x, service.get())`), or nothing but `verify` in the exact call order.

## 2. Do you mock `RestTemplate` or a payment SDK?

**No**, don't mock `RestTemplate`/`RestClient`/`WebClient` or third-party SDKs directly: their APIs are complex, and a mock can misuse them while the test still passes ("don't mock what you don't own"). Instead:

- **Wrap the SDK behind your own interface** (`PaymentGateway`); unit-test the service by mocking that interface.
- **Test the adapter** (`StripePaymentGateway`) with an integration test using WireMock or `MockRestServiceServer`: real requests, error responses, timeouts, retries.
- **Contract tests** (Spring Cloud Contract, Pact) for internal services.

## 3. Where does TDD fit?

Write a failing test → minimal code to pass → refactor. It works best for **business logic** and **bug fixes** (reproducing test first). It isn't mandatory for every line.

## Follow-up questions

- **What is the "testing trophy"?** A variant with the biggest layer in the middle; for CRUD backends, integration tests (Testcontainers) often give the most value per hour.
- **What's the right ratio?** No fixed number; the goal is fast feedback you can trust when deploying.
- **Mock cheap dependencies?** No, use real objects; replace only what is slow or nondeterministic.
- **Trap:** "A unit test tests one class with every dependency mocked." A "unit" is a behavior, not a class.
