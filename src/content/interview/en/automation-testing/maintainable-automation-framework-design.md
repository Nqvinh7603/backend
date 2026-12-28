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

Split it into layers: tests call page objects, page objects call the core (driver, waits, config), and an API client sits alongside. Every test creates its own data, runs independently and never sleeps.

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

## 1. Separate tests, page objects and API clients by folder

The frontend team renames the id of the Pay button. If 80 tests look that button up themselves, you have 80 places to fix. If the locator lives in `CheckoutPage`, you fix one line. The folders follow from that:

```text
src/test/java/
  tests/checkout/        scenarios, only call pages and API
  pages/, components/    locators + actions
  api/, data/            REST Assured client, builders
  core/                  DriverFactory, Waits, Config, listener
```

Code in `tests/` never touches `WebDriver` or `By`. When a test needs an existing order, it creates one through `api/` instead of clicking through the UI.

## 2. Shared rules when many people write tests

Without rules agreed early, a few months later everyone does things their own way. At the least you need these:

- ArchUnit or a linter blocks `Thread.sleep`. Test code is reviewed like product code.
- PRs run smoke tests in under 10 minutes; the nightly run does the full regression in parallel.
- Retry at most once, and log it. Flaky tests go on a quarantine list with a named owner.

## 3. Fixing a suite with many flaky tests

A 1,200-test suite that fails 5% gives you 60 red tests a night. Nobody reads them all in the morning, so a real bug among them slips by. Stop adding tests, measure which ones are flakiest and slowest, quarantine them and fix them. Tests that only check logic move down to the API.

After that, keep an eye on suite time, the share of failures not caused by the product, and the bugs caught before release.

## Follow-up questions

- **Build your own framework or use one (Serenity, Selenide)?** Use one if it fits, with a thin layer of your own around it.
- **Who writes UI tests?** Testers and devs together; `data-testid` is what the two sides agree on.
- **Trap:** Reward test count and everyone writes more tests while nobody fixes the false alarms. 200 tests that are always right beat 1,200 that nobody believes.
