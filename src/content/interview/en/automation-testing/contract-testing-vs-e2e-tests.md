---
title: "The E2E suite takes 2 hours and often goes red because another service changed its API. Which part of E2E can contract tests replace, and what must stay?"
level: mid
access: pro
order: 620
subtopic: strategy
tags: [contract-testing, pact, e2e, test-strategy, api-testing]
posts: [lo-trinh-automation-test-java, test-flaky-selenium-7-nguyen-nhan]
related: [rest-assured-api-vs-ui-tests, when-to-automate-vs-manual-testing, smoke-sanity-regression-testing, maintainable-automation-framework-design]
quiz:
  question: "The Order team renames the response field `totalPrice` to `total`. Which test fails earliest and points at the exact cause?"
  options:
    - "The nightly E2E suite, when the cart page shows an empty price"
    - "The contract test in the Order team's PR, because Checkout's contract still requires `totalPrice`"
    - "Checkout's unit test with a fake response Checkout wrote itself"
    - "The smoke test after deploying to production"
  answer: 1
  why: "The contract records the fields the consumer uses; the provider runs it in its own PR, so the failure shows before merge and names the field. E2E catches it late and only shows the symptom; Checkout's own mock stays green."
  wrong:
    - "The nightly E2E runs after the merge and only shows the symptom, an empty price, not the renamed field."
    - "The fake response Checkout wrote still has `totalPrice`, so this test stays green after Order's change."
    - "By then the change is in production and users may already hit the bug. It is the latest point to find out."
---

## Short answer

Contract tests replace the part of E2E that only checks whether two services still understand each other: fields, types, status codes. E2E keeps a few key journeys to check the whole system put together.

```mermaid
flowchart LR
  C["Checkout test<br/>against a Pact mock"] --> F["Contract:<br/>fields it needs"]
  F --> B["Pact Broker"]
  B --> V["Order runs the contract<br/>in its own PR"]
  V --> D["can-i-deploy"]
```

**3 points to say:**

1. Contracts catch API changes in the provider's PR.
2. Contracts don't check business logic or the UI.
3. E2E keeps only the most important journeys.

## 1. Merged in the afternoon, E2E red at night

The Order team renames `totalPrice` to `total`. Their unit tests pass, so they merge. That night E2E reports an empty price in the cart, and next morning someone has to trace it from the screen back to the Order service.

With a contract, Order's PR would have failed that afternoon, naming the missing field. Checkout's unit tests don't help, because the fake response Checkout wrote for itself still has `totalPrice`.

## 2. A contract travels from Checkout to Order

1. Checkout writes a test against a Pact mock, declaring the fields it needs.
2. Pact generates a contract file and publishes it to the Pact Broker.
3. Order's CI runs that contract against real code; cases that need data set it up with provider states.
4. Before a deploy, `can-i-deploy` asks the broker whether this version still matches its consumers.

## 3. Bugs a contract can't see

If Order adds up the total wrong but still returns the right field with the right type, the contract passes. The same goes for a covered button or a wrong URL in the staging config. Those need E2E.

In the 2-hour suite, tests that only check the API's shape move to contracts, which run in seconds inside the PR. Keep 5–10 journeys such as login, placing an order and paying.

## Follow-up questions

- **What does a tester do here?** Review that contracts cover error cases (404, 422), write provider states, and wire `can-i-deploy` into the pipeline.
- **How is it different from [REST Assured](https://steelreed.com/en/interview/automation-testing/rest-assured-api-vs-ui-tests/)?** REST Assured calls one running service. A contract checks that both sides match without standing up the whole system.
- **Trap:** Drop all E2E once contracts are in place and no test is left that knows whether a customer can pay.
