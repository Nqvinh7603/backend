---
title: "How do you run Selenium headless on CI (GitHub Actions), and how do you save screenshots and video when tests fail?"
level: mid
access: pro
order: 520
subtopic: flaky-ci
tags: [selenium, headless, ci, github-actions, screenshot]
posts: [test-flaky-selenium-7-nguyen-nhan]
related: [allure-report-automation, selenium-grid-parallel-docker, selenium-stale-element-flaky-tests]
quiz:
  question: "A test passes locally, but on headless CI it cannot find the menu. What do you check first?"
  options:
    - "Window size: headless defaults to small, so the page shows its mobile layout"
    - "The Java version on CI"
    - "The CI machine's time zone"
    - "The runner's CPU count"
  answer: 0
  why: "The default headless window is smaller than the screen the test was written on (old headless: 800x600), so a responsive page collapses the menu into a hamburger button. Set --window-size=1920,1080 to match the screen the test was written on."
  wrong:
    - "A wrong Java version usually breaks the build or startup; it does not make one menu disappear."
    - "Time zone affects date and time tests; it does not decide whether a menu is shown."
    - "Few CPUs make tests slow and prone to timeouts, but a collapsed menu comes from the page width."
---

## Short answer

CI has no screen, so run **headless** (`--headless=new`) with a **fixed window size**. When a test fails, automatically save a **screenshot, page HTML and console log**, then upload them as an **artifact** to review.

```mermaid
flowchart LR
  P["Push / PR"] --> R["Ubuntu runner<br/>Chrome preinstalled"]
  R --> T["mvn test -Dgroups=smoke"]
  T -->|"fail"| A["Screenshot, HTML, log<br/>upload-artifact"]
  T --> REP["Allure report"]
```

**3 points to say:**

1. Headless plus `--window-size=1920,1080`.
2. A listener takes a screenshot on failure.
3. Upload artifacts with `if: failure()`.

## 1. Browser config

Like an ID photo: it must be the right size, or the photo looks completely different.

```java
var options = new ChromeOptions();
options.addArguments("--headless=new", "--window-size=1920,1080");
WebDriver driver = new ChromeDriver(options);
```

## 2. Capturing on failure

```java
public void onTestFailure(ITestResult r) {     // TestNG ITestListener
  byte[] png = ((TakesScreenshot) driver()).getScreenshotAs(OutputType.BYTES);
  save("target/screenshots/" + r.getName() + ".png", png);
}
```

JUnit 5: capture in an `AfterTestExecutionCallback` (runs before `@AfterEach`); `TestWatcher` runs after `@AfterEach`, when the driver has usually quit. Also save `driver.getPageSource()`.

## 3. GitHub Actions workflow

- `actions/setup-java`, then `mvn -B test -Dgroups=smoke`.
- An `actions/upload-artifact` step with `if: failure()` for `target/screenshots`.
- Video: run on a Selenium Grid in Docker with a video-recording container.

## Follow-up questions

- **What runs on PRs vs nightly?** PRs: a few minutes of smoke. Nightly: full regression.
- **Is headless different from a real browser?** Barely, with `--headless=new`; differences are mostly window size and fonts.
- **Trap:** saving only the stack trace. Without a screenshot you can hardly tell why a UI test failed.
