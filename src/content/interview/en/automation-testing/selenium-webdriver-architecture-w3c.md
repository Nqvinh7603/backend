---
title: "How does Selenium WebDriver work? What is the W3C WebDriver protocol?"
level: junior
access: free
order: 310
subtopic: selenium-basics
tags: [selenium, webdriver, w3c, automation-test]
posts: [lo-trinh-automation-test-java]
related: [selenium-locator-strategy-stable-selectors, selenium-grid-parallel-docker, selenium-vs-playwright-vs-cypress]
quiz:
  question: "Java code calls driver.findElement(...). How does this command reach the browser?"
  options:
    - "Selenium injects JavaScript into the page and calls page functions directly"
    - "Selenium controls the operating system's mouse and keyboard"
    - "It sends a W3C HTTP request to the driver, which controls the browser"
    - "It reads the downloaded HTML file and searches for the element there"
  answer: 2
  why: "The client library turns each command into a JSON HTTP request per the W3C WebDriver standard and sends it to the driver (chromedriver, geckodriver). The driver uses the browser's own automation mechanism to run it and returns the result."
  wrong:
    - "That is how the old Selenium RC worked. WebDriver sends commands from outside the browser, over HTTP to the driver."
    - "Selenium does not touch the operating system's mouse or keyboard. The driver commands the browser directly."
    - "Elements are found in the browser's live DOM, including what JavaScript rendered, not in an HTML file."
---

## Short answer

Each test command becomes an **HTTP request** following the **W3C WebDriver** standard, sent to the **driver**; the driver controls the browser and returns JSON.

```mermaid
flowchart LR
  T["Java test<br/>selenium-java"] -->|"HTTP + JSON (W3C)"| D["chromedriver<br/>geckodriver"]
  D --> B["Chrome, Firefox"]
  T -->|"run remotely"| G["Selenium Grid"] --> D
```

**3 points to say:**

1. Three parts: client library, driver, browser.
2. W3C: every browser understands the same commands.
3. Each command is a network round trip.

## 1. Where does one command go?

Like ordering through a waiter: you (the test) name the dish, the waiter (driver) goes to the kitchen (browser) to make it.

```java
WebDriver driver = new ChromeDriver();      // starts chromedriver, opens a session
driver.get("https://shop.local/login");     // POST /session/{id}/url
driver.findElement(By.id("email"));         // POST /session/{id}/element
driver.quit();                               // DELETE /session/{id}
```

## 2. Where does the driver come from?

Since Selenium 4.6, **Selenium Manager** downloads the driver matching the browser version. No manual download or driver-management library like before.

## 3. What does the W3C standard bring?

- One API for Chrome, Firefox, Edge, Safari.
- Local or via Grid, the same protocol (`RemoteWebDriver`).
- Newer: **WebDriver BiDi** (two-way WebSocket): listen to console logs, intercept network requests.

## Follow-up questions

- **Why are Selenium tests slower than unit tests?** Each step is a network round trip and the browser must render a real page.
- **What if you forget `driver.quit()`?** Browser and driver processes keep running, and the CI machine slowly runs out of RAM.
- **Trap:** "Selenium is a testing tool." Selenium only drives the browser; assertions and reports belong to TestNG, JUnit.
