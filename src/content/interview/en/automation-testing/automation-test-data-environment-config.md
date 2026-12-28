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

Config lives outside the code and one variable picks the environment. Each test creates its own data, ideally through the API, and no two tests share an account.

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

## 1. Pick the environment with `-Denv`

`mvn test -Denv=staging` runs the same tests you run on dev; only the config file being loaded is different. Leave `env` out and the code below falls back to `dev`:

```java
String env = System.getProperty("env", "dev");
Properties p = load("config/" + env + ".properties");
String baseUrl = p.getProperty("baseUrl");
String password = System.getenv("TEST_USER_PASSWORD");
```

The password takes a separate route, through an environment variable. On CI it sits in a secret, so the `.properties` files can be committed without leaking anything.

## 2. Each test creates its own data

Two tests sign up as `lan@test.local`. Run alone, each one passes. Run in parallel, whichever comes second gets a duplicate email error, and a different test fails each time. Wiping the database beforehand doesn't help, because both tests are in the same run.

The root fix is for each test to create its own user with a unique suffix, like `lan+<UUID>@test.local`. Doing it through the API before the browser opens is faster than filling in the sign-up form and breaks less often. Add a builder and the test states only what it cares about, for example `aUser().gold().build()`.

## 3. Clean up test data

Deleting in `@AfterMethod` is the tidiest way, but it won't run if the process is killed halfway. So also tag the data `autotest` and have a nightly job remove it.

## Follow-up questions

- **Can data come from Excel?** Yes, for tables of inputs. Creating users and orders stays in code.
- **What if another team changes data on staging?** Tests that create their own data aren't affected. Rely on existing data only for things that hardly change, such as catalogs.
- **Trap:** Let the whole suite log in with one account and parallel tests will log each other out and mix up their carts.
