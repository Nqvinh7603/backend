---
title: "TestNG or JUnit 6 for automation tests: how do annotations, groups, data providers and parallel runs differ?"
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
  why: "WebDriver is not thread-safe. A shared static driver makes threads click in each other's pages. ThreadLocal<WebDriver> gives each thread its own browser, created in before and quit in after on that same thread."
  wrong:
    - "The bug goes away but so does parallelism, and the suite gets several times slower. The shared driver is still there."
    - "A shared static driver is the cause itself: 4 threads drive the same browser."
    - "`Thread.sleep` only slows things down. The threads still share a driver, so the mix-up remains."
---

## Short answer

Both do the job. TestNG has groups, `@DataProvider` and parallel runs in `testng.xml` built in. JUnit suits a Spring project that already uses it.

| | TestNG | JUnit 5 and 6 |
|---|---|---|
| Setup | `@BeforeMethod`, `@BeforeSuite` | `@BeforeEach`, `@BeforeAll` (≈ `@BeforeClass`) |
| Grouping | `groups = "smoke"` | `@Tag("smoke")` |
| Data | `@DataProvider` | `@ParameterizedTest` |
| Parallel | `parallel="methods"` | `junit-platform.properties` |

**3 points to say:**

1. Choose by team and ecosystem.
2. Groups/tags: smoke on PRs, regression nightly.
3. In parallel, one WebDriver per thread.

## 1. Run one test with many data sets using `@DataProvider`

TestNG calls `badLogins()` first, gets two rows back, then runs `showsError` once per row with that row's email and error message:

```java
@DataProvider(parallel = true)
public Object[][] badLogins() { return new Object[][] {{"", "Enter email"}, {"a@b", "Invalid email"}}; }

@Test(dataProvider = "badLogins", groups = "regression")
public void showsError(String email, String message) { ... }
```

A third case is one more row. In JUnit, `@ParameterizedTest` with `@MethodSource` does the same thing. This case is in the `regression` group, so leave it for the nightly run and let PRs run only `smoke` to stay fast.

## 2. Run in parallel with `ThreadLocal<WebDriver>`

Turn on parallel runs and one test starts clicking in another test's page. The usual cause is a single `static WebDriver` shared by the whole suite, and WebDriver is not thread-safe. Keep the driver in a `ThreadLocal` so each thread has its own browser:

```java
private static final ThreadLocal<WebDriver> DRIVER = new ThreadLocal<>();
@BeforeMethod public void open() { DRIVER.set(new ChromeDriver()); }
@AfterMethod(alwaysRun = true) public void close() { DRIVER.get().quit(); DRIVER.remove(); }
```

## 3. When to choose JUnit and when to choose TestNG

If the unit tests already run on JUnit, use it for the UI tests too and avoid maintaining two frameworks. The current version is JUnit 6, and the annotations in the table haven't changed.

TestNG is worth choosing when the UI suite lives in its own repo and you want built-in retries (`IRetryAnalyzer`); JUnit needs an extension or Maven Surefire for that. Be careful with TestNG's `dependsOnMethods`: when the first test fails the next is skipped, and running one test alone gets hard.

## Follow-up questions

- **What is `alwaysRun = true` for?** So `@AfterMethod` still runs when something before it failed, without leaking browsers.
- **Is retry good?** At most once, and log it; retries hide flakiness if nobody tracks them.
- **Trap:** A test that uses an account created by an earlier test stays green in sequence. Turn on parallel and it fails at random, somewhere different each time.
