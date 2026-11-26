---
title: "What is the test pyramid, when should you unit-test a method, and when should you mock external dependencies?"
level: mid
access: free
order: 30
tags: [test-pyramid, unit-test, integration-test]
posts: [unit-test-junit-5-va-mockito]
related: [mock-stub-spy-mockito, testcontainers-vs-h2-integration-tests, test-coverage-vs-test-quality]
---

## Short answer

The test pyramid: many unit tests (fast, cheap, pinpoint failures), fewer integration tests (real wiring with the DB, HTTP, message broker), very few end-to-end tests (slow, flaky). Unit tests pay off for logic with branches, calculations and business rules. A method that just passes data from controller to repository, unit-tested with nothing but mocks, catches almost no bugs — an integration test is worth more.

## Deep dive

### What to unit test and what not to

| Unit test | Integration test |
|---|---|
| Pricing, promotions, fees | JPA/SQL queries, entity mapping |
| Order state machine | Security config, JSON serialization |
| Complex validation | Transactions, locking, migrations |
| Algorithms, parsers | HTTP clients with real timeouts/retries |

Signs of a useless unit test: a "mirror" test that restates the code (`when(repo.find).thenReturn(x)` then `assertEquals(x, service.get())`), or a test made only of `verify` calls in call order.

### Should you mock RestTemplate or a payment SDK?

Don't mock `RestTemplate`/`WebClient` or a third-party SDK directly — their APIs are complex, and a mock can misuse them while the test still passes ("don't mock what you don't own"). Instead:

- Wrap the SDK behind your own interface, e.g. `PaymentGateway`; unit-test the service by mocking that interface.
- Test the adapter (`StripePaymentGateway`) with an integration test using WireMock or `MockRestServiceServer`: real requests, error responses, timeouts, retries.
- Add contract tests (Spring Cloud Contract, Pact) for internal services.

### TDD

Write a failing test → minimal code to pass → refactor. Most effective for business logic and bug fixes. Not mandatory for every line.

## Tips & follow-ups

- Mention the "testing trophy" variant: for CRUD backends, integration tests (Testcontainers) often give the most value per hour spent.
- Follow-up: what's the right ratio? There's no fixed number; the goal is fast feedback and confidence to deploy.
- **Common misconception:** a unit test means one class with every dependency mocked. The "unit" is a behaviour; use real objects for cheap dependencies and replace only what's slow or non-deterministic.
