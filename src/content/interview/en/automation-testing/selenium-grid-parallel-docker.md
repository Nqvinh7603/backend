---
title: "How do you run Selenium tests in parallel with Selenium Grid and Docker, and what should you watch out for?"
level: senior
access: pro
order: 540
subtopic: flaky-ci
tags: [selenium-grid, parallel, docker, remotewebdriver]
related: [testng-vs-junit5-automation, selenium-headless-ci-github-actions, selenium-webdriver-architecture-w3c]
quiz:
  question: "A Grid in Docker often reports browser crashes on heavy pages. Which setting is commonly forgotten?"
  options:
    - "Implicit wait is not enabled on the node"
    - "Shared memory /dev/shm is too small: set shm_size 2g"
    - "Java is not installed in the node container"
    - "Port 22 for SSH is missing"
  answer: 1
  why: "Chrome uses /dev/shm, which defaults to only 64MB in Docker, so heavy tabs crash the browser. Set shm_size: 2gb on the node container (or mount /dev/shm)."
  wrong:
    - "Implicit wait only sets how long element lookups wait, and it is set from test code. It does not crash browsers."
    - "Official Selenium node images include Java. Without it the node would not start at all, rather than crash on page load."
    - "Grid talks over HTTP, not SSH. Port 22 has nothing to do with browser crashes."
---

## Short answer

**Selenium Grid** receives browser requests via `RemoteWebDriver` and routes them to a free **node**. Set it up with **Docker**; tests must be **independent** for parallel runs to help.

```mermaid
flowchart LR
  T["Tests, 8 threads"] -->|"RemoteWebDriver"| R["Grid :4444<br/>router + queue"]
  R --> N1["Chrome node x4"]
  R --> N2["Firefox node x4"]
```

**3 points to say:**

1. Grid spreads browser sessions across nodes.
2. One driver per thread, separate data per test.
3. Session count depends on CPU and RAM.

## 1. Setup and connection

Like a taxi dispatcher: customers call one number, and the dispatcher sends a free car.

```java
var options = new ChromeOptions();
WebDriver driver = new RemoteWebDriver(URI.create("http://grid:4444").toURL(), options);
```

Docker Compose: one `selenium/hub` container and a few `selenium/node-chrome` containers (set `shm_size: 2gb`). For a quick try, use `selenium/standalone-chrome`.

## 2. How many parallel sessions?

Each Chrome needs about 1 CPU and 1 GB RAM. More threads than the machine can handle make tests slower and flakier. Measure suite time at 2, 4 and 8 sessions, then choose.

## 3. Before turning on parallel

- Driver in a `ThreadLocal`, quit in after.
- Data with a unique suffix, no shared accounts.
- File uploads use `LocalFileDetector`.

## Follow-up questions

- **Grid on Kubernetes with autoscaling?** Yes, nodes scale with queue length (KEDA).
- **Self-hosted Grid or cloud service?** Cloud has real Safari and many versions; self-hosted is cheaper and data stays in-house.
- **Trap:** enabling parallel for a suite with interdependent tests. The suite gets faster but fails randomly.
