---
title: "What is the difference between implicit, explicit and fluent waits? Why shouldn't you mix them?"
level: mid
access: pro
order: 330
subtopic: selenium-basics
tags: [selenium, wait, webdriverwait, flaky-test]
posts: [test-flaky-selenium-7-nguyen-nhan]
related: [selenium-stale-element-flaky-tests, selenium-locator-strategy-stable-selectors]
quiz:
  question: "A suite sets a 10-second implicit wait and also uses a 15-second WebDriverWait. What is likely to happen?"
  options:
    - "Selenium picks the smaller value, so tests run faster"
    - "The explicit wait overrides the implicit wait, nothing changes"
    - "Tests fail to compile because the two waits conflict"
    - "Wait times become unpredictable, sometimes longer than 15 seconds"
  answer: 3
  why: "Each time the explicit wait tries to find the element, the implicit wait waits again inside findElement. Two timers stack, so real wait time is unpredictable and tests fail slower. The Selenium docs advise not to mix them."
  wrong:
    - "Selenium does not pick one of them. Both run and stack on each other, so waits usually get longer."
    - "An explicit wait does not turn off the implicit one: each `findElement` attempt still waits implicitly inside."
    - "The code compiles and runs fine. The problem only shows at run time, in how long waits take."
---

## Short answer

An implicit wait applies to every `findElement`. An explicit wait waits for one specific condition, such as visible or clickable. A fluent wait is an explicit one with your own polling interval. Use explicit and leave implicit at 0.

| Type | Waits for | Use it |
|---|---|---|
| Implicit | element present in DOM | no |
| Explicit | specific condition | yes, default |
| Fluent | condition + custom polling | when tuning is needed |
| `Thread.sleep` | a fixed number of seconds | never |

**3 points to say:**

1. Wait for conditions, not seconds.
2. Mixing implicit and explicit makes wait times unpredictable.
3. "Present in the DOM" isn't "clickable".

## 1. Explicit wait for a clickable button

The page has just loaded and the Pay button is in the DOM, but it's disabled while the price is being worked out. An explicit wait keeps trying until the button is visible and enabled, for up to 10 seconds:

```java
var wait = new WebDriverWait(driver, Duration.ofSeconds(10));
WebElement pay = wait.until(ExpectedConditions.elementToBeClickable(By.cssSelector("[data-testid='pay']")));
pay.click();
wait.until(ExpectedConditions.urlContains("/orders/"));
```

`WebDriverWait` tries every 500 ms. If the button is ready after 0.8 seconds, the test moves on at about the one-second mark and doesn't sit out the full 10.

## 2. Why not to mix implicit and explicit waits

The suite sets a 10-second implicit wait, and this spot uses a 15-second `WebDriverWait`. The element isn't there, so the implicit wait holds the first `findElement` until second 10. The explicit wait checks the clock, sees 15 hasn't passed, tries again and is held for another 10. The Selenium docs tell you not to mix the two.

## 3. Change the polling interval with `FluentWait`

When you need a different polling interval or want to ignore a particular exception, use `FluentWait`:

```java
Wait<WebDriver> wait = new FluentWait<>(driver)
    .withTimeout(Duration.ofSeconds(30)).pollingEvery(Duration.ofMillis(500))
    .ignoring(StaleElementReferenceException.class);
```

500 ms is also the default. For a slow background job, stretch it to a few seconds so you make fewer calls.

## 4. Why not to use `Thread.sleep`

`Thread.sleep(3000)` in 500 tests is 1,500 seconds, or 25 minutes. And on a slow CI machine, 3 seconds may still not be enough.

## Follow-up questions

- **What timeout to set?** 10–15 seconds for UI; if you need longer, check through the API.
- **Spinner covers the button, what to wait for?** `invisibilityOfElementLocated(spinner)`, then click, because `elementToBeClickable` can't tell that the button is covered.
- **Trap:** `presenceOfElementLocated` passes even while the element is hidden, so the `click()` right after it still fails.
