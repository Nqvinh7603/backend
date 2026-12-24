---
title: "How do you test APIs with REST Assured, and when should you test through the API instead of the UI?"
level: mid
access: pro
order: 610
subtopic: strategy
tags: [rest-assured, api-testing, test-pyramid, automation-test]
posts: [lo-trinh-automation-test-java]
related: [automation-test-data-environment-config, when-to-automate-vs-manual-testing, maintainable-automation-framework-design]
quiz:
  question: "You need to check 30 combinations of cart discount rules. What is the most sensible approach?"
  options:
    - "30 UI tests, each clicking through the whole checkout flow"
    - "Check manually before every release"
    - "Test the 30 combinations via API, keep 1–2 UI tests for the main flow"
    - "One long UI test checking all 30 combinations in a row"
  answer: 2
  why: "Business rules checked via API are much faster and less brittle than via UI. The UI only needs to prove the main flow is wired correctly. That is the spirit of the test pyramid."
  wrong:
    - "30 full click-throughs are slow and break on UI changes, while the thing under test is the pricing rules."
    - "30 combinations by hand each release is costly and easy to get wrong; it is exactly the repetitive work to automate."
    - "If an early combination fails, the rest never run, and a long test makes it hard to see where it broke."
---

## Short answer

**REST Assured** makes HTTP calls and checks responses in `given / when / then` style. Check business rules **via the API**; keep only a few **main flows** in the **UI**.

| Layer | Count | Time per test |
|---|---|---|
| Unit | the most | milliseconds |
| API, integration | many | under 1 second |
| UI end-to-end | few | 10–60 seconds |

**3 points to say:**

1. Logic and data: test via the API.
2. UI: main flows and display.
3. Use the API to prepare data for UI tests.

## 1. A REST Assured test

Like calling the warehouse instead of driving there to look.

```java
given().baseUri(baseUrl).auth().oauth2(token)
    .contentType(JSON).body(Map.of("sku", "TSHIRT-M", "qty", 2))
.when().post("/api/orders")
.then().statusCode(201).body("status", equalTo("NEW")).body("total", equalTo(398000));
```

## 2. How the API helps UI tests

- Create users and orders via API, then open the browser right on the screen under test.
- Log in via API and set the cookie in the browser: skip the login screen in 200 tests.

## 3. What to check in the API?

Status code, body, validation errors (400), permissions (401, 403), and the JSON contract (schema) to catch backend field changes.

## Follow-up questions

- **How to check the schema?** `matchesJsonSchemaInClasspath("order.json")`.
- **Check the DB after calling the API?** When you must be sure data is stored correctly; prefer reading it back via API GET.
- **Trap:** "UI tests can check everything." They can, but they are slow, brittle and bad at pinpointing where the bug is.
