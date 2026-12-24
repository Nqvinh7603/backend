---
title: "What is StaleElementReferenceException, why are Selenium tests flaky, and how do you fix them?"
level: mid
access: pro
order: 510
subtopic: flaky-ci
tags: [selenium, stale-element, flaky-test, wait]
posts: [test-flaky-selenium-7-nguyen-nhan]
related: [selenium-implicit-explicit-fluent-wait, page-object-model-vs-page-factory, selenium-locator-strategy-stable-selectors]
quiz:
  question: "A test stores the WebElement of the first table row, clicks Filter, then reads its text and gets StaleElementReferenceException. Why?"
  options:
    - "The locator is wrong, so the element is not found"
    - "The browser was closed midway"
    - "The table re-rendered after filtering; the old element is no longer in the DOM"
    - "The implicit wait is too short"
  answer: 2
  why: "A WebElement refers to one specific DOM node. Clicking Filter makes the frontend re-render the table, discarding the old node even if it looks identical. Find the element again after the table finishes rendering."
  wrong:
    - "A wrong locator would throw `NoSuchElementException` at lookup. Here the element was found earlier."
    - "A closed browser gives `NoSuchSessionException` or `NoSuchWindowException`, not a stale element."
    - "Implicit wait only applies during `findElement`. It cannot revive a stored reference."
---

## Short answer

**Stale**: an element you found is **no longer in the DOM** because the page re-rendered. Fix it by **finding it again once the page settles**; don't hold a `WebElement` for long.

| Flaky cause | Fix |
|---|---|
| Holding a `WebElement` across a re-render | keep `By`, find on use |
| Clicking before it is ready | explicit wait on the right condition |
| Shared data | each test creates its own data |
| Test order dependency | independent tests |

**3 points to say:**

1. Stale means an expired reference, not a wrong locator.
2. Wait for the page to settle, then find again.
3. Flakiness has causes; retry is not a fix.

## 1. Fixing the table filter case

Like cinema seats: when the cinema rearranges seats, the old ticket no longer points to the right spot.

```java
WebElement first = driver.findElement(FIRST_ROW);
driver.findElement(FILTER).click();
wait.until(ExpectedConditions.stalenessOf(first));                 // old table has been replaced
String text = wait.until(visibilityOfElementLocated(FIRST_ROW)).getText();
```

## 2. Investigating flaky tests

- Run one test 20-50 times in a loop to reproduce.
- Check screenshots, console logs and video at failure.
- Track each test's failure rate; tests over the threshold go to a quarantine list and get fixed within the week.

## Follow-up questions

- **Catch the exception and retry?** Only inside the wait (`ignoring`), never wrap a whole step in try-catch.
- **Test fails only on CI?** Usually a slower machine, a smaller headless screen, or parallel runs.
- **Trap:** raising timeouts everywhere. Tests get slower while the root cause stays.
