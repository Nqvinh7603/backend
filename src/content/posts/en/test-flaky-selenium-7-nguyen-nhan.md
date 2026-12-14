---
title: "Flaky Selenium tests: 7 causes and how to fix them"
description: "Tests that pass and fail with no code change make the whole team stop trusting the suite. The seven most common causes in Selenium with Java (sleeps, wrong waits, weak locators, stale elements, shared data, order dependence, the CI environment) and how to fix each at the root."
date: 2026-12-14
area: devops-tooling
level: mid
access: free
kind: practice
series: backend-advanced
tags: [automation-test, selenium, flaky-test, wait, ci]
---

:::summary
```mermaid
flowchart LR
  F["Flaky test"] --> T["Timing: sleeps, wrong waits"]
  F --> L["Weak locators, stale elements"]
  F --> D["Shared data, test order"]
  F --> E["CI differs from local"]
```

- A flaky test always has a cause; **retries only hide it**.
- Most of it comes from **waiting the wrong way** and **shared data**.
- Reproduce by **running one test many times**, then read screenshots and logs.
- Track each test's flaky rate, **quarantine** the ones over the threshold and fix them on a deadline.

**Read on if:** your Selenium suite turns a few tests red every night and nobody trusts it any more.
:::

## 1. The problem

A 300-test suite runs every night. Every morning 4–8 tests are red, and a re-run turns them green. Soon everyone clicks "re-run" instead of reading the error, and a real bug reaches production because "it's probably flaky again".

## 2. Seven causes

### 2.1 `Thread.sleep`

A fixed sleep is too short on a slow machine and wasted on a fast one. Replace it with an explicit wait on a condition. Details: [implicit, explicit and fluent waits](https://steelreed.com/en/interview/automation-testing/selenium-implicit-explicit-fluent-wait/).

### 2.2 Waiting for the wrong condition, or mixing implicit and explicit waits

`presenceOfElementLocated` only says the element is in the DOM, not that it can be clicked. If a spinner still covers it, the click misses. Wait for `elementToBeClickable` or for the spinner to disappear. Turn implicit waits off.

### 2.3 Locators tied to layout

Absolute XPath, generated classes, "the nth item". A small layout change breaks them, or worse, they find a different element. Use `data-testid`. Details: [choosing stable locators](https://steelreed.com/en/interview/automation-testing/selenium-locator-strategy-stable-selectors/).

### 2.4 Stale elements

Holding a `WebElement` across a re-render (filtering a table, a React re-render). Keep the `By` and find again once the page is stable.

```java
WebElement old = driver.findElement(FIRST_ROW);
driver.findElement(FILTER).click();
wait.until(ExpectedConditions.stalenessOf(old));
String text = wait.until(ExpectedConditions.visibilityOfElementLocated(FIRST_ROW)).getText();
```

Details: [StaleElementReferenceException](https://steelreed.com/en/interview/automation-testing/selenium-stale-element-flaky-tests/).

### 2.5 Shared data

Every test logs in with the same account and the same cart. Run them in parallel and they step on each other. Each test creates its own data through the API with a unique suffix. Details: [test data and environment config](https://steelreed.com/en/interview/automation-testing/automation-test-data-environment-config/).

### 2.6 Order-dependent tests

Test B uses the order test A created. Run B alone, or change the order, and it fails. Each test must set up its own preconditions.

### 2.7 CI differs from your machine

Headless opens a small window so the page shows its mobile layout, CI machines are slower, and parallel tests fight for CPU. Set `--window-size=1920,1080` and cap parallel sessions to the CPU you have. Details: [running headless on GitHub Actions](https://steelreed.com/en/interview/automation-testing/selenium-headless-ci-github-actions/).

## 3. The process

| Step | What to do |
| --- | --- |
| Detect | record every run, compute each test's failure rate |
| Reproduce | run it 20–50 times with screenshots, HTML, console logs |
| Quarantine | take tests over the threshold out of the merge gate, give them an owner |
| Fix | fix the root cause from the 7 groups above, don't raise timeouts blindly |
| Prevent | ban `Thread.sleep` with a lint rule, review test code |

## 4. Exercise

### Exercise 1: a test that flips

The "add to cart" test fails about 1 in 10 runs on CI with `ElementClickInterceptedException`. It has never failed locally. How do you investigate and fix it?

::::deep[Solution to Exercise 1]
This exception means another element covered the button at click time, usually a spinner, a toast or a cookie banner. CI is slower, so the spinner stays longer. Check the failure screenshot to see what covers it. Fix: wait for `invisibilityOfElementLocated(spinner)` and then `elementToBeClickable(button)`; dismiss the cookie banner once during setup or set the consent cookie in code. Don't work around it with a JavaScript click, because real users are covered too.
::::

## Summary

- Flakiness has a concrete cause; retries are a bandage.
- Wait on conditions, turn implicit waits off, drop `Thread.sleep`.
- `data-testid` locators, keep the `By`, find again after a re-render.
- Each test creates its own data and doesn't depend on order.
- CI: a fixed window size and as many parallel sessions as the machine can take.
- Measure, quarantine and fix on a deadline so the team trusts the suite again.

Previous post: [an automation testing roadmap with Java for beginners](https://steelreed.com/en/posts/lo-trinh-automation-test-java/). All interview questions: [Testing: Manual and Automation](https://steelreed.com/en/interview/automation-testing/).

## English vocabulary

| Term | Pronunciation | Meaning | Example sentence for an interview |
| --- | --- | --- | --- |
| flaky test | /ˈfleɪki test/ | a test that passes and fails with no code change | "We track the flaky rate of every test." |
| quarantine | /ˈkwɒrəntiːn/ | moving unstable tests out of the merge gate | "Flaky tests go into quarantine with an owner." |
| stale element | /steɪl ˈelɪmənt/ | an element you found that is no longer in the DOM | "The table re-rendered, so the element went stale." |
| race condition | /reɪs kənˈdɪʃn/ | a result that depends on the timing of two things | "Clicking before the spinner disappears is a race condition." |
| root cause | /ruːt kɔːz/ | the underlying cause | "Retries hide the root cause instead of fixing it." |
