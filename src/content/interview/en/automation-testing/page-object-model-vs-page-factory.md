---
title: "What is the Page Object Model, how is Page Factory different, and should you still use it?"
level: mid
access: pro
order: 420
subtopic: framework-basics
tags: [page-object-model, page-factory, selenium, test-design]
posts: [lo-trinh-automation-test-java]
related: [selenium-locator-strategy-stable-selectors, selenium-stale-element-flaky-tests, maintainable-automation-framework-design]
quiz:
  question: "Why have many teams dropped Page Factory's @FindBy and gone back to By + explicit waits?"
  options:
    - "Page Factory proxies hide when elements are looked up, so explicit waits are hard to place"
    - "Page Factory only works with Firefox"
    - "@FindBy does not support CSS selectors"
    - "Page Factory was removed in Selenium 4"
  answer: 0
  why: "PageFactory.initElements creates proxies; elements are looked up again on each method call. The lookup time is hidden, so it is hard to place explicit waits correctly; with @CacheLookup you hit StaleElementReferenceException when the page re-renders. Keeping By and finding on demand is clearer."
  wrong:
    - "Page Factory works with any browser that has a WebDriver, not just Firefox."
    - "`@FindBy` has `css`, along with `id`, `xpath`, `name` and others."
    - "Selenium 4 for Java still ships `PageFactory`. Teams drop it because lookup timing is hard to control."
---

## Short answer

**Page Object Model**: each page is a class holding **locators** and **actions**; the test just calls `loginAs(user)`. **Page Factory** initializes elements with `@FindBy`; many teams have dropped it.

```mermaid
flowchart LR
  T["Test: reads like a script"] --> P["LoginPage<br/>locators + actions"]
  P --> D["WebDriver"]
  P -->|"returns"| H["HomePage"]
```

**3 points to say:**

1. A UI change means editing one class.
2. The Page Object returns data; the test asserts.
3. Keep `By`, find elements when needed.

## 1. A lean Page Object

Like a TV remote: you press "channel 5" without knowing the circuits inside.

```java
public class LoginPage extends BasePage {   // BasePage: driver, type(), click()
  private static final By EMAIL = By.cssSelector("[data-testid='email']");
  private static final By PASSWORD = By.cssSelector("[data-testid='password']");
  private static final By SUBMIT = By.cssSelector("[data-testid='login-submit']");
  public HomePage loginAs(User u) {
    type(EMAIL, u.email()); type(PASSWORD, u.password()); click(SUBMIT);
    return new HomePage(driver);
  }
}
```

## 2. What is wrong with Page Factory?

`@FindBy` + `PageFactory.initElements` creates **proxies**: elements are looked up on every call, and the lookup time is hidden. Waiting at the right moment is hard; add `@CacheLookup` and stale errors are common on React pages. `By` + explicit waits is clearer.

## 3. What about large pages?

Extract **component objects** for repeated parts: header, table, dialog. Pages are composed of components.

## Follow-up questions

- **What should methods return?** The next page, so the test reads in one flow.
- **Use a `BasePage` parent class?** Yes, for click, type, wait; don't stuff business logic into it.
- **Trap:** asserting inside the Page Object. One page serves many tests, and each test checks something different.
