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

Use Awaitility: it re-checks a condition every 100 ms by default, passes as soon as it holds and fails at the deadline. In unit tests, make the code run synchronously.

| Approach | Fast machine | Slow CI |
| --- | --- | --- |
| `Thread.sleep(2000)` | waits 2 s for nothing | can still fail |
| Awaitility, at most 10 s | passes after a few hundred ms | waits longer, stays green |
| Synchronous executor (unit test) | no wait | no wait |

**3 points to say:**

1. Wait for a condition, not for a fixed time.
2. Unit tests: swap in an executor that runs synchronously.
3. Integration tests: Awaitility with an explicit deadline.

## 1. Waiting for a Kafka listener to write to the DB with Awaitility

`kafkaTemplate.send()` returns before the listener has read the message. Check the database on the next line and there's almost certainly nothing there yet. How long the listener takes depends on the machine, so the test has to ask more than once:

```java
kafkaTemplate.send("orders", event);

await().atMost(Duration.ofSeconds(10))
       .untilAsserted(() -> assertThat(repo.findById(id)).isPresent());
```

When the assertion fails, Awaitility waits 100 ms and tries again. If the listener finishes after 300 ms, the test passes right after that; the full 10 seconds are used only when something is broken or the machine is far too slow.

## 2. Running `@Async` and `CompletableFuture` synchronously in unit tests

Let the service receive its `Executor` from outside. The test passes `Runnable::run` or Spring's `SyncTaskExecutor`, so the work runs on the test's own thread and can be checked as soon as the call returns. Creating a class with `@Async` through plain `new` also runs synchronously, because the annotation only works through Spring's proxy.

For a method returning a `CompletableFuture`, call `get(5, SECONDS)`. Avoid `join()`: it has no timeout and can hang the whole suite. For code that waits until a certain time, inject a `Clock`, see [testing code that calls now()](https://steelreed.com/en/interview/testing/inject-clock-time-dependent-tests/).

## Follow-up questions

- **How do you assert that nothing happens?** `await().during(2, SECONDS).until(...)`: the condition must hold for the full 2 seconds.
- **What if async tests affect each other?** Give each test its own id, topic or key so it never reads another test's data.
- **Trap:** Raise the sleep from 2 to 10 seconds and every run pays the full 10, while a heavily loaded CI can still go red.
