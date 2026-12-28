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

CI machines have no screen, so run Chrome with `--headless=new` and a fixed window size. When a test fails, save a screenshot, the page HTML and the console log, then upload them as an artifact.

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

## 1. Set the window size for headless runs

The same test passes on your laptop, and CI says it can't find the menu. Look at the window size first. Headless opens a small window by default, so a responsive page folds the menu into a hamburger button. Set the size you had when writing the test:

```java
var options = new ChromeOptions();
options.addArguments("--headless=new", "--window-size=1920,1080");
WebDriver driver = new ChromeDriver(options);
```

## 2. Take a screenshot when a test fails

TestNG calls `onTestFailure` as soon as the test fails, while the browser is still open:

```java
public void onTestFailure(ITestResult r) {     // TestNG ITestListener
  byte[] png = ((TakesScreenshot) driver()).getScreenshotAs(OutputType.BYTES);
  save("target/screenshots/" + r.getName() + ".png", png);
}
```

In JUnit 5 and 6, capture in an `AfterTestExecutionCallback`, because it runs before `@AfterEach`. `TestWatcher` runs later, and by then the driver has usually quit. Save `driver.getPageSource()` as well, so you can tell whether the element was in the HTML at all.

## 3. Upload screenshots as a GitHub Actions artifact

When the job ends, GitHub throws the runner away, and the images in `target/` go with it. The workflow needs these steps:

1. `actions/setup-java`, then `mvn -B test -Dgroups=smoke`.
2. `actions/upload-artifact` for `target/screenshots`, with `if: failure()`. Without that condition the upload is skipped exactly when a test fails.

For video, run on a Selenium Grid in Docker with a recording container added.

## Follow-up questions

- **What runs on PRs vs nightly?** PRs get a few minutes of smoke tests, the nightly run gets the full regression.
- **Is headless different from a real browser?** Barely, with `--headless=new`; most differences come from window size and fonts.
- **Trap:** Keep only the stack trace and you know which line failed but not what was on the screen, so you end up rerunning and guessing.
