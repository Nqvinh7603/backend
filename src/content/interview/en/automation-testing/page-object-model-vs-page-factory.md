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

The Page Object Model puts a page's locators and actions in one class, so the test just calls `loginAs(user)`. Page Factory is a way to declare elements with `@FindBy`. For new code, keep `By` with explicit waits.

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

## 1. Writing a page object for the login page

A login test calls `loginPage.loginAs(user)` and gets a `HomePage` back. How the email field is found and which button gets clicked is none of its business:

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

If a dev changes the button's `data-testid`, you edit the `SUBMIT` constant and every login test stays as it is.

## 2. How Page Factory creates proxies for `@FindBy`

With Page Factory you declare `@FindBy(css = "...") WebElement submit` and call `PageFactory.initElements`. The `submit` field now holds a proxy, which goes looking for the element each time you call `submit.click()`. That lookup is nowhere to be seen in the code, so it's hard to tell where an explicit wait should go.

Add `@CacheLookup` and the proxy keeps the first element it found. Once React rebuilds that button, you get a `StaleElementReferenceException`.

Selenium 4 still ships Page Factory, so an old suite that runs well doesn't need it ripped out.

## 3. Extract a shared header into a component object

Copy the header's locators into each page object and a header change means edits everywhere again. Pull it out into a component object, and let `HomePage` and `CartPage` both hold a `HeaderComponent`. Shared tables and dialogs get the same treatment.

## Follow-up questions

- **What should methods return?** The next page when the action navigates, so the test reads in one flow.
- **Use a `BasePage` parent class?** Yes, for click, type and wait. Business logic belongs elsewhere.
- **Trap:** With asserts inside the Page Object, the next test that checks something else needs an extra parameter or a copied method. Return the data and let each test assert.
