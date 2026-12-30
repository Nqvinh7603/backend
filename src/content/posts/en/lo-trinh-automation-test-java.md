---
title: "An automation testing roadmap with Java for beginners: what to learn first"
description: "You test by hand and want to move to automation: what to learn first. From choosing test cases and just enough Java to Selenium, Page Objects, API tests and CI, following one discount-code feature, in about 9 to 14 weeks."
date: 2026-12-14
area: devops-tooling
level: junior
access: free
kind: concept
series: backend-fundamentals
tags: [automation-test, selenium, java, testng, rest-assured, roadmap]
---

:::summary
Learn how to choose test cases first, then just enough Java, then Selenium. After that come Page Objects, tests through the API, and running on CI. At a steady pace it takes about 9 to 14 weeks, and you can follow a single feature the whole way.
:::

You test an online shop by hand. A new version ships every two weeks, and each time you click through the same 60 old cases, which takes a full day. Start straight from Selenium and you soon have a script that clicks a button, but one UI change breaks it. The order below follows one feature: a 10% discount code for orders from 500,000 đồng.

## Test case design with boundary values and decision tables

**Spend the first two weeks on choosing test cases, because wrong or missing cases still let bugs through, however fast the automated runs are.**

| Technique | For the discount code |
| --- | --- |
| Boundary values | Try 499,999 (no discount), 500,000 and 500,001 (discount), because it is easy to write `>` instead of `>=` |
| [Equivalence partitioning](https://steelreed.com/en/interview/automation-testing/equivalence-partitioning-boundary-value/) | 600,000 and 700,000 behave the same, so one is enough |
| [Decision table](https://steelreed.com/en/interview/automation-testing/decision-table-state-transition-testing/) | Combine total, expired code, new and returning customers to see which case you missed |

Interviews often add [how severity differs from priority](https://steelreed.com/en/interview/automation-testing/bug-life-cycle-severity-priority/), and how [smoke, sanity and regression testing](https://steelreed.com/en/interview/automation-testing/smoke-sanity-regression-testing/) differ.

## The Java you need for automation testing

**Two to three weeks cover the Java you need for testing. Leave Spring, JPA and threads for later.**

| Learn | What for |
| --- | --- |
| Classes, objects, inheritance | Most important: in the Page Object step every web page becomes a class |
| `List`, `Map` | Hold test data, check a list of products |
| Exceptions | Read the stack trace of a red test yourself |
| Lambdas | Understand `wait.until(d -> ...)` |
| Maven | Add a library, run `mvn test` |

If you have never written Java, follow the [learning path from zero](https://steelreed.com/en/learn/) up to the lesson on exceptions.

## Selenium WebDriver, explicit waits and locators

**Tests break least when they wait for a condition with an explicit wait and find elements by `data-testid`.**

Selenium is a library that controls the browser from code, and takes about two to three weeks to learn:

```java
WebDriver driver = new ChromeDriver();
var wait = new WebDriverWait(driver, Duration.ofSeconds(10));
driver.get("https://shop.local/login");
wait.until(ExpectedConditions.elementToBeClickable(By.cssSelector("[data-testid='login-submit']"))).click();
```

- Selenium finds the right driver for your Chrome version by itself, so skip tutorials that tell you to download `chromedriver`.
- The last line waits until the button can be clicked, for at most 10 seconds. `Thread.sleep(3000)` wastes three seconds on a fast day and still fails on a slow one. See [the kinds of waits](https://steelreed.com/en/interview/automation-testing/selenium-implicit-explicit-fluent-wait/).
- `data-testid` is an attribute developers add just for tests, so the button can change colour, position or text. If you can't get them added, look at [other ways to choose locators](https://steelreed.com/en/interview/automation-testing/selenium-locator-strategy-stable-selectors/).

After that, practise with [iframes, new tabs and dialogs](https://steelreed.com/en/interview/automation-testing/selenium-iframe-window-alert-file-upload/), and read [how WebDriver talks to the browser](https://steelreed.com/en/interview/automation-testing/selenium-webdriver-architecture-w3c/), because interviewers often ask about it.

## The Page Object Model with TestNG or JUnit

**A Page Object keeps a page's locators and actions in one class, so renaming a button means changing one line.**

Say 20 tests all log in, and a developer renames `login-submit` to `signin-submit`: you have 20 places to fix. With a `LoginPage` class, tests only call `loginPage.loginAs(user)`. For the name Page Factory, read [this comparison](https://steelreed.com/en/interview/automation-testing/page-object-model-vs-page-factory/).

Plan about two weeks and learn one framework well, preferably the one used where you want to work:

| Framework | Choose it when |
| --- | --- |
| TestNG | You don't know what they use and you write UI tests: groups, multiple data sets and parallel runs are built in |
| JUnit | A Spring project already has it. It is at version 6 now, material for JUnit 5 still works |

Details in [TestNG or JUnit](https://steelreed.com/en/interview/automation-testing/testng-vs-junit5-automation/).

## API testing with REST Assured

**Check most pricing rules through the API, and keep only one or two key flows in the UI, such as placing an order from start to finish.**

- The discount code has about ten combinations. Through the UI, all ten mean logging in, adding a product and opening the cart.
- Calling the API directly with REST Assured is much faster and rarely breaks because of a UI change.
- The API also creates users and products for the UI tests.

Plan one to two weeks, and read [when to test through the API](https://steelreed.com/en/interview/automation-testing/rest-assured-api-vs-ui-tests/) and [when to automate](https://steelreed.com/en/interview/automation-testing/when-to-automate-vs-manual-testing/).

## Run tests on CI with GitHub Actions

**In the last one to two weeks, move the suite to CI so the whole team can use it.**

1. Run it on [GitHub Actions in headless mode](https://steelreed.com/en/interview/automation-testing/selenium-headless-ci-github-actions/) and save a screenshot when a test fails.
2. Add an [Allure report](https://steelreed.com/en/interview/automation-testing/allure-report-automation/) so others can read the results.
3. When the suite gets long, run it in parallel with [Selenium Grid with Docker](https://steelreed.com/en/interview/automation-testing/selenium-grid-parallel-docker/).
4. When tests pass and fail at random, read [7 causes of flaky tests](https://steelreed.com/en/posts/test-flaky-selenium-7-nguyen-nhan/).

Mid-level interviews ask a lot about this part and the API part. To find out what you still need to learn, open the [tester question set](https://steelreed.com/en/interview/automation-testing/).

## Exercises

### Exercise 1: a suite for a sample shop

Write 5 UI tests (log in, search for a product, add to cart, apply a discount code, place an order) and 10 API tests for the cart. Run them on GitHub Actions and save a screenshot when one fails.

::::deep[Hints for Exercise 1]
Create the user and products through the API in `@BeforeMethod`, with a UUID in each test's email so that tests don't share data. Write Page Objects for `LoginPage`, `ProductPage` and `CartPage`. Only the order flow needs the UI from start to finish; check the discount combinations through the API. In the workflow, run `mvn -B test`, then add an `upload-artifact` step with `if: failure()`.
::::

## English vocabulary

| Term | Pronunciation | Meaning | Example sentence for an interview |
| --- | --- | --- | --- |
| test case | /test keɪs/ | one test: steps, data, expected result | "Each test case has clear steps and an expected result." |
| locator | /ləʊˈkeɪtə/ | how you find an element on the page | "We use data-testid locators so UI changes don't break tests." |
| explicit wait | /ɪkˈsplɪsɪt weɪt/ | waiting for a specific condition | "An explicit wait replaced every Thread.sleep in the suite." |
| page object | /peɪdʒ ˈɒbdʒekt/ | a class wrapping a page's locators and actions | "The page object hides locators from the test." |
| regression suite | /rɪˈɡreʃn swiːt/ | tests re-run to make sure old features still work | "Our regression suite runs every night on CI." |
