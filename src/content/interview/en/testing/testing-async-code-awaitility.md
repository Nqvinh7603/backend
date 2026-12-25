---
title: "How do you test asynchronous code (@Async, Kafka listeners) without Thread.sleep?"
level: mid
access: pro
order: 240
subtopic: integration-tests
tier: extended
tags: [awaitility, async, kafka, flaky-test, integration-test]
posts: [test-spring-boot-slice-va-testcontainers, spring-kafka-spring-amqp-thuc-chien]
related: [spring-async-pitfalls, testcontainers-vs-h2-integration-tests, wiremock-third-party-api-tests, agent-disables-flaky-tests]
quiz:
  question: "A test sends an event to Kafka, then `Thread.sleep(2000)` before checking the database. On CI it's sometimes red. What's the fix?"
  options:
    - "Raise it to `Thread.sleep(10000)` to be safe"
    - "Use `await().atMost(10, SECONDS).untilAsserted(...)`: re-check until it passes or time runs out"
    - "Call the listener method directly in the test and skip Kafka"
    - "Mark the test as dev-machine only"
  answer: 1
  why: "Awaitility polls every 100 ms by default and passes as soon as the condition holds, so it's fast on a fast machine and waits long enough on a slow CI. A longer sleep only slows the suite and can still fail."
  wrong:
    - "Every run now costs 10 more seconds, and a CI slower than that still goes red."
    - "Fine for unit-testing the logic, but then the topic, deserialization and listener config are no longer tested."
    - "Taking the test out of CI removes the safety net; the bug shows up only after merge."
---

## Short answer

**Awaitility** re-checks the condition every 100 ms (the default), **passes as soon as it holds** and fails at a **deadline**. In unit tests, make the code **run synchronously**.

| Approach | Fast machine | Slow CI |
| --- | --- | --- |
| `Thread.sleep(2000)` | waits 2 s for nothing | can still fail |
| Awaitility, at most 10 s | passes after a few hundred ms | waits longer, stays green |
| Synchronous executor (unit test) | no wait | no wait |

**3 points to say:**

1. Wait on a condition, not on time.
2. Unit tests: swap the executor for one that runs synchronously.
3. Integration tests: Awaitility with an explicit deadline.

## 1. How do you write it?

Like waiting for the kettle: glance at it every few seconds instead of setting a hard 5-minute timer.

```java
kafkaTemplate.send("orders", event);

await().atMost(Duration.ofSeconds(10))
       .untilAsserted(() -> assertThat(repo.findById(id)).isPresent());
```

## 2. What about unit tests?

- Inject an `Executor` instead of creating one; tests pass `Runnable::run` or a `SyncTaskExecutor` so work runs at once.
- `CompletableFuture`: the test calls `get(5, SECONDS)` (`join()` has no timeout), no sleep.
- Timer-based code: inject a `Clock` and move time, see [testing code that calls now()](https://steelreed.com/en/interview/testing/inject-clock-time-dependent-tests/).

## Follow-up questions

- **How do you assert that nothing happens?** `await().during(2, SECONDS).until(...)`: the condition must hold for that whole window.
- **Async tests interfering with each other?** Give each test its own id, topic or key so it never reads another test's data.
- **Trap:** "A longer sleep fixes flakiness." The suite gets slower and CI still fails under load.
