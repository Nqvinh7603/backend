---
title: "What is Allure Report used for in automation testing, and what makes a good report?"
level: mid
access: pro
order: 530
subtopic: flaky-ci
tags: [allure, reporting, testng, junit5, ci]
related: [selenium-headless-ci-github-actions, maintainable-automation-framework-design]
quiz:
  question: "The team wants the Allure report to show which tests failed most over the last 2 weeks. What is needed?"
  options:
    - "Add @Severity(CRITICAL) to every test"
    - "Take screenshots for passing tests too"
    - "Switch to running tests sequentially"
    - "Keep the previous run's history folder before generating a new report"
  answer: 3
  why: "Allure computes trends and flip-flopping tests from the history folder. On CI, copy the old report's history into allure-results before generating; otherwise each report only knows the current run."
  wrong:
    - "`@Severity` only labels how serious a test is; it stores nothing about earlier runs."
    - "A screenshot is evidence for one run. A 2-week trend needs the results of the earlier runs."
    - "Sequential or parallel does not change what the report has: without history it only sees the current run."
---

## Short answer

**Allure** turns test results into an HTML report: each **step**, **screenshots** on failure, and the **history** of runs. Even people who didn't write the tests can see what broke.

| Part | Used for |
|---|---|
| `@Step` | records each business step |
| Attachment | screenshot, HTML, log |
| `@Feature`, `@Severity` | grouping and importance |
| History | trends, flaky tests |

**3 points to say:**

1. Steps read like a business script.
2. Failed tests must have screenshots and logs attached.
3. Keep history to spot flakiness.

## 1. Wiring it into tests

Like an airplane's black box: it records every step for later investigation.

```java
@Step("Log in as {user.email}")
public HomePage loginAs(User user) { ... }

Allure.addAttachment("screenshot", new ByteArrayInputStream(png));
```

Add `allure-testng` or `allure-junit5`; results go to `target/allure-results`.

## 2. On CI

- Generate the report with `allure generate`, publish to GitHub Pages or keep it as an artifact.
- Copy the previous `history` into `allure-results` to get trends.
- Post the report link to the chat channel when the nightly suite fails.

## 3. A good report

Test names describe behavior ("a guest who is not logged in cannot place an order"), failures state expected vs actual, and **product bugs** are separated from **environment issues**.

## Follow-up questions

- **Failed vs broken?** In Allure, failed is a wrong assert; broken is any other exception (environment, locator).
- **Do you need Allure?** For a small suite the Surefire report is enough; with many readers Allure pays off.
- **Trap:** a pretty report nobody reads. Tie it to the process: a nightly failure gets an owner.
