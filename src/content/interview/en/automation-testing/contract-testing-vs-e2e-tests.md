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

Contract tests replace the part of E2E that **only checks two services still understand each other** (fields, types, status codes). E2E keeps **a few key journeys** to check the whole system put together: config, data, UI.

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

## 1. What does each catch?

Like a plug and socket: the contract checks the pins still fit; E2E plugs everything in and checks the lights come on.

| Bug | Contract | E2E |
|---|---|---|
| Field renamed, removed, type changed | early, names the field | late, shows a symptom |
| Status code or URL changed | yes | yes |
| Wrong amount, wrong business rule | no | yes |
| Wrong environment config or data | no | yes |
| UI bug | no | yes |

## 2. How does a contract test run?

1. The consumer (Checkout) writes a test against a **Pact mock**, declaring the request and the fields it needs.
2. Pact produces a **contract file** and publishes it to a **Pact Broker**.
3. The provider (Order) runs the contract against **real code** in CI; cases needing data set it up with **provider states**.
4. Before deploying, `can-i-deploy` asks the broker whether this version still matches every consumer.

## 3. A proposal for the 2-hour suite

- Tests that only check the **API shape** move to contracts that run in seconds in the PR.
- Keep 5–10 E2E journeys: login, place an order, pay.

## Follow-up questions

- **What does a tester do in contract testing?** Review that contracts cover error cases (404, 422), write provider states, wire `can-i-deploy` into the pipeline.
- **How is it different from REST Assured?** REST Assured calls one running service; a contract checks both sides match without standing up the whole system. See [REST Assured](https://steelreed.com/en/interview/automation-testing/rest-assured-api-vs-ui-tests/).
- **Trap:** "With contract tests we can drop all E2E." A contract doesn't know whether the price is right or the button works.
