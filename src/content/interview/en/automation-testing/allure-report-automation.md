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

Allure turns test results into an HTML report with each step, screenshots on failure and the history of past runs. People who didn't write the tests can see what broke.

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

## 1. Add `@Step` and screenshots

A log that only says `NoSuchElementException` doesn't tell you which screen the browser was on. With steps and a screenshot attached, the report shows whether login worked and what the screen looked like when it broke.

```java
@Step("Log in as {user.email}")
public HomePage loginAs(User user) { ... }

Allure.addAttachment("screenshot", new ByteArrayInputStream(png));
```

Add `allure-testng` or `allure-junit5`, and enable the AspectJ weaver, since `@Step` isn't recorded without it. Results go to `allure-results` by default; set `allure.results.directory` if you want them under `target/`.

## 2. Keep `history` to get trends on CI

Every run gets a fresh runner, so Allure only knows about the current one. With Allure 2, the order is:

1. Take the `history` folder from the previous report and copy it into `allure-results`.
2. Run `allure generate`.
3. Publish to GitHub Pages or keep the report as an artifact, and post the link to chat if the suite failed.

With `history` kept, you can see which tests failed most over the last two weeks.

## 3. Write clear test names and failure messages

Name tests after behavior, such as "a guest who is not logged in cannot place an order", and have failures show both the expected and the actual value. Keep product bugs apart from environment problems, because different people fix them.

## Follow-up questions

- **Failed vs broken?** Failed means an assert was wrong. Broken is any other exception, usually a locator or the environment.
- **Does a small suite need Allure?** The Surefire report is enough. Allure earns its setup cost when people outside the test team read it too.
- **Trap:** Build the report without assigning a reader and the suite can stay red all week unnoticed.
