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

**Implicit** applies to every `findElement`. **Explicit** waits for **one specific condition** (visible, clickable). **Fluent** is explicit with a custom polling interval. Use explicit, turn implicit off.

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

## 1. What does an explicit wait look like?

Like waiting for the green light before going, instead of counting 30 seconds.

```java
var wait = new WebDriverWait(driver, Duration.ofSeconds(10));
WebElement pay = wait.until(ExpectedConditions.elementToBeClickable(By.cssSelector("[data-testid='pay']")));
pay.click();
wait.until(ExpectedConditions.urlContains("/orders/"));
```

## 2. What is a fluent wait for?

When you need to poll more often or ignore specific exceptions, e.g. waiting for an order to change status after a background job runs:

```java
Wait<WebDriver> wait = new FluentWait<>(driver)
    .withTimeout(Duration.ofSeconds(30)).pollingEvery(Duration.ofMillis(500))
    .ignoring(StaleElementReferenceException.class);
```

## 3. Why is `Thread.sleep` harmful?

Sleeping 3 seconds: on a slow CI machine it's still not enough, on a fast one it's wasted. 500 tests × 3 seconds is 25 minutes of useless waiting.

## Follow-up questions

- **What timeout to set?** 10–15 seconds for UI; needing more is a sign to check via the API.
- **Spinner covers the button, what to wait for?** `invisibilityOfElementLocated(spinner)`, then click.
- **Trap:** "`presenceOfElementLocated` is enough." An element in the DOM can still be hidden or covered.
