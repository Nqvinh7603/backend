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

Tests ask for a browser through `RemoteWebDriver`, and the Grid routes each request to a free node. Run the Grid in Docker. Parallel runs only help when the tests don't depend on each other.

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

## 1. Connect to Selenium Grid with `RemoteWebDriver`

Replace `new ChromeDriver()` with the code below and Chrome no longer opens on the machine running the tests. The Grid on port 4444 finds a free node and starts the session there; if none is free, the request waits in a queue.

```java
var options = new ChromeOptions();
WebDriver driver = new RemoteWebDriver(URI.create("http://grid:4444").toURL(), options);
```

In Docker Compose, declare one `selenium/hub` container and a few `selenium/node-chrome` containers. For a quick try, a single `selenium/standalone-chrome` is enough.

## 2. Raise `shm_size` so Chrome doesn't crash in Docker

By default Docker gives a container only 64 MB of shared memory at `/dev/shm`, and Chrome uses it heavily. Light pages load fine, then a heavy one crashes the browser. Set `shm_size: 2gb` on every Chrome node.

## 3. Choose the session count by CPU and RAM

Each Chrome needs about 1 CPU and 1 GB of RAM. Open 8 sessions on a 4-CPU machine and they fight over the CPU, so tests slow down and start timing out. Run the suite at each level and pick the fastest one that adds no new failures.

## 4. Separate the driver and data for each test

Two tests that share one cart are fine one after the other. At the same time, one deletes the item the other just added. Before you turn parallel on, check that:

- The driver sits in a `ThreadLocal` and quits in the after step.
- Data has a unique suffix and no account is shared.
- File upload tests use `LocalFileDetector`.

## Follow-up questions

- **Grid on Kubernetes with autoscaling?** Yes, KEDA adds nodes as the queue grows.
- **Self-hosted Grid or cloud service?** Cloud has real Safari and many versions; self-hosted is cheaper and data stays in-house.
- **Trap:** Going parallel while test B still needs data left by test A. The suite does get faster, but it fails at random, somewhere new each time.
