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

REST Assured makes HTTP calls and checks the response in `given / when / then` style. Check business rules through the API and keep only a few main flows in the UI.

| Layer | Count | Time per test |
|---|---|---|
| Unit | the most | milliseconds |
| API, integration | many | under 1 second |
| UI end-to-end | few | 10–60 seconds |

**3 points to say:**

1. Logic and data: test via the API.
2. UI: main flows and display.
3. Use the API to prepare data for UI tests.

## 1. Testing the order API with REST Assured

`TSHIRT-M` costs 199,000 VND. Order two and the server should answer 201 with an order in status `NEW` and a total of 398,000:

```java
given().baseUri(baseUrl).auth().oauth2(token)
    .contentType(JSON).body(Map.of("sku", "TSHIRT-M", "qty", 2))
.when().post("/api/orders")
.then().statusCode(201).body("status", equalTo("NEW")).body("total", equalTo(398000));
```

No browser opens, so the test is quick, and when it fails it names the wrong field. Add the error cases too: 400 for a missing field, 401 without a token, 403 without permission.

## 2. Check 30 discount combinations through the API

Through the UI a test takes 10–60 seconds, so 30 of them one after another take 5 to 30 minutes. Through the API each takes under a second, and all 30 finish in less than half a minute. Keep one or two UI tests to prove that the Order button calls the right endpoint and the price shows correctly.

## 3. Prepare data and log in through the API

A UI test for the order detail page has no need to start from picking products. Create the user and the order through the API, then open that page directly. Login works too: fetch the cookie through the API, open any page on the same domain, call `addCookie` and reload. If 200 tests need a login, that's 200 fewer trips through the login screen.

## Follow-up questions

- **How do you notice the backend changing a field?** Check the schema: `matchesJsonSchemaInClasspath("order.json")`, from the `json-schema-validator` module.
- **Check the DB after calling the API?** When you must be sure data is stored correctly; prefer reading it back via API GET.
- **Trap:** Putting everything in UI tests does work, but the suite is slow and brittle, and each failure means digging from the browser all the way down to the DB.
