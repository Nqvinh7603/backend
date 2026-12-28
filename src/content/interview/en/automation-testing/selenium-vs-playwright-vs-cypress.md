---
title: "Selenium, Playwright or Cypress: which tool for a new project, and when should you keep Selenium?"
level: senior
access: pro_only
order: 650
subtopic: strategy
tags: [selenium, playwright, cypress, tool-selection]
related: [selenium-webdriver-architecture-w3c, maintainable-automation-framework-design]
quiz:
  question: "A Java team has 800 stable Selenium tests and needs to add tests on Safari on real iPhones. What is the most sensible path?"
  options:
    - "Keep Selenium and also run on a Grid or a service with real Safari"
    - "Rewrite everything in Cypress"
    - "Move everything to Playwright because it has WebKit"
    - "Drop Safari from the test scope"
  answer: 0
  why: "A large stable suite is an asset; rewriting takes months. W3C-standard Selenium runs real Safari via safaridriver or cloud services. Playwright's WebKit is its own build, not Safari on an iPhone."
  wrong:
    - "Cypress cannot run Safari on a real iPhone, and rewriting 800 stable tests takes months."
    - "Playwright's WebKit is its own desktop build, not Safari on a real iPhone."
    - "The requirement is to add Safari on iPhone. Dropping it abandons those users and solves nothing."
---

## Short answer

If you already have a stable Selenium suite, keep it. For a new Java project, try Playwright first, because it waits by itself and records traces. Cypress suits teams that write JavaScript or TypeScript.

| | Selenium | Playwright | Cypress |
|---|---|---|---|
| Languages | Java, Python, C#, JS | Java, JS, Python, .NET | JS, TS |
| Auto-wait | no | yes | yes |
| Real Safari | yes | own WebKit build | no |
| Multiple tabs | yes | yes | limited |

**3 points to say:**

1. Choose by the team's language and the browsers you must support.
2. Have a stable Selenium suite: don't rewrite it for taste.
3. New Java project: consider Playwright for Java.

## 1. Keep Selenium for Safari on real iPhones

If your 800 Selenium tests are green, leave them alone and also run them on a Grid or a cloud service with real iPhones. Selenium follows the W3C standard and can drive real Safari through `safaridriver`. Playwright's WebKit is its own desktop build, and Cypress doesn't run on an iPhone. Rewriting 800 tests would take months and still leave this requirement open.

## 2. Choose Playwright for a new Java project

Playwright is less work here. `page.getByTestId("pay").click()` waits for the button by itself, where Selenium needs you to write the wait. When a test fails, you open the trace viewer and step through what happened. What Selenium has in return is the largest ecosystem.

Cypress shows each step very clearly, but it struggles when a flow crosses several tabs or domains, and a Java team would be writing tests in another language.

## 3. When to move away from Selenium

When the old suite is slow enough to drag CI out, or flaky because of waits the new tool would handle. You'll run two suites side by side for a while, so do it gradually: new tests go in the new tool, old ones move when they need fixing anyway.

## Follow-up questions

- **Interviewer asks "which is best"?** Ask about the team's language, the browsers to support and the existing suite.
- **Can Playwright replace Grid?** The Node version has parallel runs and sharding built in; the Java version relies on JUnit or TestNG.
- **Trap:** Switching tools in the hope of ending flakiness. Shared data and interdependent tests move to the new tool with you.
