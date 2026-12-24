---
title: "TestNG or JUnit 5 for automation tests: how do annotations, groups, data providers and parallel runs differ?"
level: mid
access: pro
order: 430
subtopic: framework-basics
tags: [testng, junit5, data-provider, parallel, automation-test]
posts: [lo-trinh-automation-test-java]
related: [automation-assertions-soft-assert, selenium-grid-parallel-docker, automation-test-data-environment-config]
quiz:
  question: "Running 4 parallel threads, tests click in each other's browsers. How do you fix it?"
  options:
    - "Set thread-count to 1 to be safe"
    - "Use one static WebDriver shared by the whole suite"
    - "Add Thread.sleep between tests"
    - "One WebDriver per thread, held in a ThreadLocal"
  answer: 3
  why: "WebDriver is not thread-safe. A shared static driver makes threads step on each other. ThreadLocal<WebDriver> gives each thread its own browser, created in before and quit in after on that same thread."
  wrong:
    - "The bug goes away but so does parallelism, and the suite gets several times slower. The shared driver is still there."
    - "A shared static driver is the cause itself: 4 threads drive the same browser."
    - "`Thread.sleep` only slows things down. The threads still share a driver, so the mix-up remains."
---

## Short answer

Both are good enough. **TestNG** has groups, `@DataProvider` and parallel runs in `testng.xml` built in. **JUnit 5** fits Spring projects already on JUnit.

| | TestNG | JUnit 5 |
|---|---|---|
| Setup | `@BeforeMethod`, `@BeforeSuite` | `@BeforeEach`, `@BeforeAll` (≈ `@BeforeClass`) |
| Grouping | `groups = "smoke"` | `@Tag("smoke")` |
| Data | `@DataProvider` | `@ParameterizedTest` |
| Parallel | `parallel="methods"` | `junit-platform.properties` |

**3 points to say:**

1. Choose by team and ecosystem.
2. Groups/tags: smoke on PRs, regression nightly.
3. In parallel, one WebDriver per thread.

## 1. Data provider

Like trying one recipe with several sets of ingredients.

```java
@DataProvider(parallel = true)
public Object[][] badLogins() { return new Object[][] {{"", "Enter email"}, {"a@b", "Invalid email"}}; }

@Test(dataProvider = "badLogins", groups = "regression")
public void showsError(String email, String message) { ... }
```

## 2. Safe parallel runs

```java
private static final ThreadLocal<WebDriver> DRIVER = new ThreadLocal<>();
@BeforeMethod public void open() { DRIVER.set(new ChromeDriver()); }
@AfterMethod(alwaysRun = true) public void close() { DRIVER.get().quit(); DRIVER.remove(); }
```

## 3. Differences worth mentioning

- TestNG has `dependsOnMethods`; overuse couples tests and makes them hard to run alone.
- TestNG has `IRetryAnalyzer`; JUnit needs an extension or Maven Surefire retries.

## Follow-up questions

- **What is `alwaysRun = true` for?** So `@AfterMethod` still runs when the test fails, without leaking browsers.
- **Is retry good?** At most once, and log it; retries hide flakiness if nobody tracks them.
- **Trap:** tests that depend on run order. Turn on parallel and they break randomly.
