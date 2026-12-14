---
title: "An automation testing roadmap with Java for beginners: what to learn first"
description: "From testing fundamentals and just enough Java to Selenium WebDriver, TestNG or JUnit 5, Page Objects, API tests with REST Assured and running on CI. What to learn at each stage, what to practise, and which interview questions come up."
date: 2026-12-14
area: devops-tooling
level: junior
access: free
kind: concept
series: backend-fundamentals
tags: [automation-test, selenium, java, testng, rest-assured, roadmap]
---

:::summary
```mermaid
flowchart LR
  A["1. Testing fundamentals"] --> B["2. Just enough Java"]
  B --> C["3. Selenium WebDriver"]
  C --> D["4. TestNG / JUnit 5<br/>Page Objects"]
  D --> E["5. API tests<br/>REST Assured"]
  E --> F["6. CI, reports<br/>parallel runs"]
```

- Learn **testing fundamentals first**: automating a bad test case only gives you bad results faster.
- **Just enough Java**: classes, collections, exceptions, Maven. No Spring yet.
- Right after Selenium, learn **waits and Page Objects**; don't stop at "I can click a button".
- **API tests** and **CI** are what interviewers ask about most at mid level.

**Read on if:** you test by hand and want to move to automation, or you're a developer who wants to write decent UI tests.
:::

## 1. Testing fundamentals (1–2 weeks)

Before writing code, you need to know **what to test**. Automation interviews still ask about this.

- Test case design: equivalence partitioning, boundary values, decision tables.
- The bug life cycle, severity vs priority, writing a bug report.
- How smoke, sanity and regression testing differ.

Questions to review: [bug life cycle, severity and priority](https://steelreed.com/en/interview/automation-testing/bug-life-cycle-severity-priority/) · [smoke, sanity, regression](https://steelreed.com/en/interview/automation-testing/smoke-sanity-regression-testing/).

## 2. Just enough Java (2–3 weeks)

You don't need to become a backend developer. You need to read and write:

| Topic | Where it shows up in tests |
| --- | --- |
| Classes, objects, inheritance | Page Objects, `BasePage` |
| `List`, `Map` | test data, checking lists on a page |
| Exceptions, try-with-resources | error handling, closing resources |
| Maven, `pom.xml` | adding libraries, running `mvn test` |
| Basic lambdas | `wait.until(d -> ...)` |

## 3. Selenium WebDriver (2–3 weeks)

Understand **how WebDriver talks to the browser**, then practise the three things that decide whether tests are stable: locators, waits and contexts (iframes, tabs, alerts).

```java
WebDriver driver = new ChromeDriver();
var wait = new WebDriverWait(driver, Duration.ofSeconds(10));
driver.get("https://shop.local/login");
wait.until(ExpectedConditions.elementToBeClickable(By.cssSelector("[data-testid='login-submit']"))).click();
```

Questions to review: [WebDriver and the W3C protocol](https://steelreed.com/en/interview/automation-testing/selenium-webdriver-architecture-w3c/) · [choosing stable locators](https://steelreed.com/en/interview/automation-testing/selenium-locator-strategy-stable-selectors/) · [implicit, explicit and fluent waits](https://steelreed.com/en/interview/automation-testing/selenium-implicit-explicit-fluent-wait/).

## 4. A test framework: TestNG or JUnit 5, Page Objects (2 weeks)

Pick one framework and learn it well: lifecycle annotations, groups, data providers, parallel runs. Organise code as **Page Objects** so a UI change means editing one place.

Questions to review: [TestNG or JUnit 5](https://steelreed.com/en/interview/automation-testing/testng-vs-junit5-automation/) · [Page Object Model and Page Factory](https://steelreed.com/en/interview/automation-testing/page-object-model-vs-page-factory/).

## 5. API tests with REST Assured (1–2 weeks)

Most business rules should be checked through the API: faster and far less brittle than the UI. Use the API to create data for UI tests.

Questions to review: [REST Assured and when to test through the API](https://steelreed.com/en/interview/automation-testing/rest-assured-api-vs-ui-tests/) · [when to automate](https://steelreed.com/en/interview/automation-testing/when-to-automate-vs-manual-testing/).

## 6. CI, reports, parallel runs (1–2 weeks)

Run headless on GitHub Actions, take screenshots on failure, add Allure reports, then Selenium Grid with Docker. This is what separates "can write a script" from "can build a test suite for a team".

## 7. Final exercise

### Exercise 1: a suite for a sample shop

Write 5 UI tests (log in, search a product, add to cart, apply a discount code, place an order) and 10 API tests for the cart. Run them on GitHub Actions and save screenshots on failure.

::::deep[Hints for Exercise 1]
Create the user and products through the API in `@BeforeMethod`, with a UUID email per test. Page Objects for LoginPage, ProductPage, CartPage. Only the order flow needs the UI end to end; discount-code combinations are checked through the API. Workflow: `mvn -B test`, then an `upload-artifact` step with `if: failure()`.
::::

## Summary

- Testing fundamentals first, tools second.
- Enough Java to write Page Objects and read a stack trace.
- Selenium: stable locators and explicit waits matter more than memorising commands.
- TestNG or JUnit 5, Page Objects, then API tests with REST Assured.
- CI, reports and parallel runs take you to mid level.

All interview questions for this topic: [Testing: Manual and Automation](https://steelreed.com/en/interview/automation-testing/). Next post: [flaky Selenium tests: 7 causes and how to fix them](https://steelreed.com/en/posts/test-flaky-selenium-7-nguyen-nhan/).

## English vocabulary

| Term | Pronunciation | Meaning | Example sentence for an interview |
| --- | --- | --- | --- |
| test case | /test keɪs/ | one test: steps, data, expected result | "Each test case has clear steps and an expected result." |
| locator | /ləʊˈkeɪtə/ | how you find an element on the page | "We use data-testid locators so UI changes don't break tests." |
| explicit wait | /ɪkˈsplɪsɪt weɪt/ | waiting for a specific condition | "An explicit wait replaced every Thread.sleep in the suite." |
| page object | /peɪdʒ ˈɒbdʒekt/ | a class wrapping a page's locators and actions | "The page object hides locators from the test." |
| regression suite | /rɪˈɡreʃn swiːt/ | tests re-run to make sure old features still work | "Our regression suite runs every night on CI." |
