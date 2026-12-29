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

You test an online shop by hand. A new version ships every two weeks, and each time you click through the same 60 old cases, which takes a full day. You want a machine to do the clicking, so you look for tutorials, and every one of them opens Selenium in the first minute.

Learning that way, you soon have a script that clicks a button, but you soon abandon it as well, because one UI change breaks it. The order below is slower in the first weeks, and it follows one feature: a 10% discount code for orders from 500,000 đồng.

## Test case design with boundary values and decision tables

You don't need to write code in the first two weeks. Write down on paper which order totals you would try for the discount code. 499,999 gets no discount, 500,000 does, 500,001 does. Bugs are often right at the 500,000 boundary, because it is easy to write `>` where `>=` was meant. Picking numbers at the boundary is called boundary value analysis, and it comes with [equivalence partitioning](https://steelreed.com/en/interview/automation-testing/equivalence-partitioning-boundary-value/): 600,000 and 700,000 behave the same, so one of them is enough.

Besides the total, there are expired codes, new customers and returning ones. Put the conditions together in a [decision table](https://steelreed.com/en/interview/automation-testing/decision-table-state-transition-testing/) and you can see which case you missed. If the cases are wrong or incomplete, automated runs will still miss bugs, however fast they are.

Automation interviews still ask about this part, usually with two more questions: [how severity differs from priority](https://steelreed.com/en/interview/automation-testing/bug-life-cycle-severity-priority/), and how [smoke, sanity and regression testing](https://steelreed.com/en/interview/automation-testing/smoke-sanity-regression-testing/) differ.

## The Java you need for automation testing

This part takes two to three weeks, and you don't have to go as deep as a backend developer. Classes, objects and inheritance matter most, because in the Page Object step every web page becomes a class. `List` and `Map` hold test data and help you check a list of products. Spend a little extra time on exceptions: a red test shows you a stack trace, and you have to be able to read it yourself. For lambdas, understanding `wait.until(d -> ...)` is enough. For Maven, know how to add a library and run `mvn test`.

Leave Spring, JPA and threads for later. If you have never written Java, follow the [learning path from zero](https://steelreed.com/en/learn/) up to the lesson on exceptions.

## Selenium WebDriver, explicit waits and locators

After Java comes Selenium, a library that controls the browser from code. This part takes about two to three weeks and starts with this code:

```java
WebDriver driver = new ChromeDriver();
var wait = new WebDriverWait(driver, Duration.ofSeconds(10));
driver.get("https://shop.local/login");
wait.until(ExpectedConditions.elementToBeClickable(By.cssSelector("[data-testid='login-submit']"))).click();
```

The first line opens Chrome. Selenium now finds the right driver for your Chrome version by itself, so skip the tutorials that tell you to download `chromedriver`. The last line is the one worth learning: wait until the button can be clicked, for at most 10 seconds, and click as soon as it can. Beginners often write `Thread.sleep(3000)` here. On a fast day you waste three seconds, and on a slow day the test still fails. See [the kinds of waits](https://steelreed.com/en/interview/automation-testing/selenium-implicit-explicit-fluent-wait/).

`data-testid` is an attribute developers add just for tests. The button can change colour, position or text and the test still finds it. If the page doesn't have any, ask the developers. Only if you can't get them, look at [other ways to choose locators](https://steelreed.com/en/interview/automation-testing/selenium-locator-strategy-stable-selectors/).

After that, practise with [iframes, new tabs and dialogs](https://steelreed.com/en/interview/automation-testing/selenium-iframe-window-alert-file-upload/), and read [how WebDriver talks to the browser](https://steelreed.com/en/interview/automation-testing/selenium-webdriver-architecture-w3c/), because interviewers like that question.

## The Page Object Model with TestNG or JUnit

You now have 20 tests, and each one starts by logging in. One day a developer renames `login-submit` to `signin-submit`, all 20 tests fail, and you have 20 places to fix.

Page Objects solve exactly this problem. Write a `LoginPage` class that holds the locators and actions of the login page, and let tests only call `loginPage.loginAs(user)`. The next rename is a one-line change. Give this about two weeks, together with a framework that runs your tests. When you run into the name Page Factory, read [this comparison](https://steelreed.com/en/interview/automation-testing/page-object-model-vs-page-factory/).

For the framework, choose TestNG or JUnit and learn that one well, preferably the one used where you want to work. If you don't know yet, I would take TestNG for a UI suite, because groups, multiple data sets and parallel runs are all built in. If a Spring project already has JUnit, stay with JUnit. It is at version 6 now, but material written for JUnit 5 still works. Details in [TestNG or JUnit](https://steelreed.com/en/interview/automation-testing/testng-vs-junit5-automation/).

## API testing with REST Assured

Go back to the sheet of paper from week one. Your discount code has about ten combinations. Checking them through the UI means logging in, adding a product and opening the cart ten times, just to read one number.

Calling the cart API directly with REST Assured is much faster and rarely breaks because of a UI change. Most pricing rules belong here, and the UI only keeps one or two of the most important flows, such as placing an order from start to finish. The API also creates users and products for the UI tests, with no clicking. Plan one to two weeks, and read [when to test through the API](https://steelreed.com/en/interview/automation-testing/rest-assured-api-vs-ui-tests/) and [when to automate](https://steelreed.com/en/interview/automation-testing/when-to-automate-vs-manual-testing/).

## Run tests on CI with GitHub Actions

If the suite only runs on your machine, nobody else on the team can use it. In the last one to two weeks, move it to [GitHub Actions in headless mode](https://steelreed.com/en/interview/automation-testing/selenium-headless-ci-github-actions/) and save a screenshot whenever a test fails. Add an [Allure report](https://steelreed.com/en/interview/automation-testing/allure-report-automation/) so that others on the team can read the results, then [Selenium Grid with Docker](https://steelreed.com/en/interview/automation-testing/selenium-grid-parallel-docker/) once the suite is long enough to need parallel runs.

Mid-level interviews ask a lot about this part and the API part. Once you are on CI you will meet tests that pass and fail at random, which is the time to read [7 causes of flaky tests](https://steelreed.com/en/posts/test-flaky-selenium-7-nguyen-nhan/). To find out what you still need to learn, open the [tester question set](https://steelreed.com/en/interview/automation-testing/).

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
