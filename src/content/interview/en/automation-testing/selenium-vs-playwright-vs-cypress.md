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

**Selenium**: W3C standard, many languages, real browsers. **Playwright**: auto-waiting, good traces, has a Java version. **Cypress**: easy to use but JavaScript only.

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

## 1. Real strengths and weaknesses

- Selenium: you write your own waits and helpers; in return it has the largest ecosystem.
- Playwright: `page.getByTestId("pay").click()` waits for the element to be ready; the trace viewer replays each step on failure.
- Cypress: runs inside the browser with a very visual step-by-step replay; struggles with multiple tabs and domains.

## 2. Is switching tools worth it?

Count the cost: rewriting, training, running two suites side by side for a while. Worth it when the old suite is chronically flaky or slow enough to drag CI. Switch gradually: new tests in the new tool, old tests moved only when touched.

## Follow-up questions

- **Interviewer asks "which is best"?** Ask back about context: language, browsers, existing suite.
- **Can Playwright replace Grid?** It has built-in parallelism; very large suites still need multiple machines.
- **Trap:** switching tools to end flakiness. Shared data and interdependent tests are flaky in every tool.
