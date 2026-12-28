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

The Selenium library turns each test command into an HTTP request that follows the W3C WebDriver standard and sends it to a driver. The driver controls the browser and returns JSON.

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

## 1. Each Selenium command is an HTTP request

`new ChromeDriver()` starts a chromedriver process on your machine. It opens an HTTP port and waits, and from then on each line of Java is a request to that port:

```java
WebDriver driver = new ChromeDriver();      // starts chromedriver, opens a session
driver.get("https://shop.local/login");     // POST /session/{id}/url
driver.findElement(By.id("email"));         // POST /session/{id}/element
driver.quit();                               // DELETE /session/{id}
```

For `findElement`, chromedriver searches the page's live DOM, including anything JavaScript added, and returns an id for the element. A later `click()` sends that id along.

## 2. Selenium Manager downloads the matching chromedriver

Chromedriver has to match Chrome's major version, so every Chrome update used to mean downloading a new driver. Since Selenium 4.6, Selenium Manager fetches the matching one for you. A new project doesn't need a driver-management library.

## 3. The W3C standard makes switching browsers easy

Chrome, Firefox, Edge and Safari all accept the W3C commands. Swap `ChromeDriver` for `FirefoxDriver` and leave the rest alone. To run on another machine, point `RemoteWebDriver` at a Grid; the protocol is the same.

Request and response over HTTP has one limitation: the browser can't tell the test anything on its own. To listen to console logs or intercept network requests, use WebDriver BiDi, which runs over a two-way WebSocket.

## Follow-up questions

- **Why are Selenium tests slower than unit tests?** Each step is a network round trip and the browser must render a real page.
- **What if you forget `driver.quit()`?** Browser and driver processes keep running, and the CI machine slowly runs out of RAM.
- **Trap:** Call Selenium a test framework and you'll be asked where the assertions are. It only drives the browser; assertions and reports come from TestNG or JUnit.
