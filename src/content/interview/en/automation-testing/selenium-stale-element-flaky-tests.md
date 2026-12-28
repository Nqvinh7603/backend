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

This exception says that an element you found earlier has been removed from the DOM, usually because the page re-rendered. Don't hold on to a `WebElement` for long; find it again when you need it.

| Flaky cause | Fix |
|---|---|
| Holding a `WebElement` across a re-render | keep `By`, find on use |
| Clicking before it is ready | explicit wait on the right condition |
| Shared data | each test creates its own data |
| Test order dependency | independent tests |

**3 points to say:**

1. Stale means an expired reference; the locator is still right.
2. Wait for the page to settle, then find again.
3. Flakiness has causes; retry only hides them.

## 1. Find the element again after a re-render

The `first` variable points at the table's first `<tr>`. Click Filter, and the frontend builds a new table and throws the old tag away. The new row may look identical, but `first.getText()` throws `StaleElementReferenceException`. Wait until the old tag is gone, then look it up again with `By`:

```java
WebElement first = driver.findElement(FIRST_ROW);
driver.findElement(FILTER).click();
wait.until(ExpectedConditions.stalenessOf(first));                 // old table has been replaced
String text = wait.until(visibilityOfElementLocated(FIRST_ROW)).getText();
```

Some pages keep the tag and only swap the text inside. There `stalenessOf` waits until it times out and fails, so wait for the new content with `textToBe(FIRST_ROW, "...")`.

## 2. Steps to find the cause of a flaky test

One green rerun tells you nothing. Look for the cause in this order:

1. Run that test alone 20–50 times until the failure shows up. 3 failures in 50 runs is a 6% failure rate; write it down to compare after the fix.
2. Open the screenshot, console log and video of a failed run and match them against the causes in the table above.
3. If you can't fix it right away, quarantine it so it doesn't block others, and fix it within the week.

If it always passes alone and fails in the full suite, suspect shared data or test order first.

## Follow-up questions

- **Catch the exception and retry?** Inside a wait, with `ignoring(...)`, yes. Don't wrap the whole test step in try-catch.
- **Test fails only on CI?** Usually a slower machine, a smaller headless window, or parallel runs.
- **Trap:** Raising timeouts everywhere only makes tests fail more slowly. An expired reference stays unusable however long you wait.
