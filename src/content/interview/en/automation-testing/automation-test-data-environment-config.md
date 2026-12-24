---
title: "How do you manage test data and multi-environment config (dev, staging) in automation tests?"
level: mid
access: pro
order: 440
subtopic: framework-basics
tags: [test-data, configuration, environment, automation-test]
related: [testng-vs-junit5-automation, rest-assured-api-vs-ui-tests, maintainable-automation-framework-design]
quiz:
  question: "Tests pass alone but randomly fail when the suite runs in parallel, due to duplicate sign-up emails. What is the root fix?"
  options:
    - "Rerun failed tests until they pass"
    - "Each test creates its own data with a unique suffix"
    - "Wipe the database before every suite run"
    - "Order tests so the sign-up test always runs first"
  answer: 1
  why: "Shared data is a major source of flakiness in parallel runs. When each test creates its own data (via API, emails with a UUID), tests don't collide and can run alone. Wiping the DB or ordering tests only hides the problem and blocks parallel runs."
  wrong:
    - "Rerunning only hides the symptom: two tests can still sign up with the same email on the next run."
    - "Wiping the DB before the suite does not stop two tests in the same run from using the same email."
    - "Parallel runs have no fixed order, and other tests using the same email still collide."
---

## Short answer

Keep **config** out of code and pick the environment with one variable. Each test **creates its own data** (ideally via API), never sharing accounts.

| What | Where |
|---|---|
| Per-environment URL, timeout | `config/staging.properties` |
| Passwords, tokens | environment variables, CI secrets |
| Per-test data | created via API at runtime |
| Static data (catalogs) | pre-seeded, read-only |

**3 points to say:**

1. `-Denv=staging` picks the environment, no code changes.
2. Each test creates and cleans up its own data.
3. Never commit passwords to the repo.

## 1. Reading config

Like a travel suitcase: same suitcase, different clothes per destination.

```java
String env = System.getProperty("env", "dev");
Properties p = load("config/" + env + ".properties");
String baseUrl = p.getProperty("baseUrl");
String password = System.getenv("TEST_USER_PASSWORD");
```

## 2. How to create data?

- Call the API to create users and orders before opening the browser: fast, less brittle.
- Add a unique suffix: `lan+` + UUID + `@test.local`.
- Use a **builder** (`aUser().gold().build()`) so the test states only what it cares about.

## 3. Cleanup

Delete the data you created in `@AfterMethod`, or tag it `autotest` and run a nightly cleanup job.

## Follow-up questions

- **Read data from Excel?** Fine for input tables; data-creation logic still belongs in code.
- **Other teams change staging data?** Don't rely on existing data; create your own.
- **Trap:** one test account shared by the whole suite. In parallel, tests log each other out and mix up carts.
