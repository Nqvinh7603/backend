---
title: "How do you design a maintainable Java automation framework for a team of 5–10 testers?"
level: senior
access: pro_only
order: 660
subtopic: strategy
tags: [framework-design, page-object-model, automation-test, maintainability]
posts: [lo-trinh-automation-test-java]
related: [page-object-model-vs-page-factory, rest-assured-api-vs-ui-tests, selenium-vs-playwright-vs-cypress]
quiz:
  question: "After a year, a 1,200-test UI suite takes 3 hours and fails 5% every night; nobody trusts it. What should you do first?"
  options:
    - "Add 3 retries to every test"
    - "Buy more machines to run more in parallel"
    - "Write more tests to raise coverage"
    - "Measure the flakiest and slowest tests, quarantine them, move logic checks to the API"
  answer: 3
  why: "A suite nobody trusts is worthless. Measure to find which tests cause noise, quarantine and fix them, and push logic checks down to the API for speed and stability. Retries and more machines only hide the problem and cost more."
  wrong:
    - "Retries turn flaky tests green and make the suite even slower. Real intermittent bugs get hidden too."
    - "More machines make it faster, but it still fails 5%, so the result is trusted no more than before."
    - "Adding tests to a noisy suite only makes it slower and redder. Trust has to come back first."
---

## Short answer

Use **clear layers**: scenarios → page objects → core (driver, waits, config), with an API client alongside. Rules: **independent tests, no sleeps, self-created data**.

```mermaid
flowchart TD
  T["Test: business scenario"] --> P["Page / component object"]
  T --> A["API client, data builder"]
  P --> C["Core: DriverFactory, Wait, Config"]
  A --> C
  C --> R["Allure, screenshot, log"]
```

**3 points to say:**

1. Separate layers; tests read like scenarios.
2. Logic goes to the API; the UI keeps the main flows.
3. Track the flaky rate and suite time.

## 1. Folder structure

Like a restaurant kitchen: prep area, cooking area, plating area; nobody chops vegetables on the plating counter.

```text
src/test/java/
  tests/checkout/        scenarios, only call pages and API
  pages/, components/    locators + actions
  api/, data/            REST Assured client, builders
  core/                  DriverFactory, Waits, Config, listener
```

## 2. Conventions that keep the suite healthy

- Review test code like product code; ban `Thread.sleep` with a linter or ArchUnit.
- PRs: smoke under 10 minutes. Nightly: parallel regression.
- Retry at most once and log it; flaky tests go to a quarantine list with an owner.

## 3. What to measure?

Suite time, the rate of failures not caused by product bugs, and bugs caught by tests before release. If test count grows while these get worse, you are building tech debt.

## Follow-up questions

- **Build your own framework or use one (Serenity, Selenide)?** Use one if it fits; write a thin layer around it.
- **Who writes UI tests?** Testers and devs together; `data-testid` locators become a shared contract.
- **Trap:** measuring success by test count. 1,200 tests nobody trusts are worse than 200 that are always right.
