---
title: "What problem does the Observer pattern solve, and what pitfalls must a publisher avoid?"
level: mid
access: pro
order: 450
subtopic: structural-behavioral-patterns
tags: [observer, behavioral-pattern, concurrency]
posts: [observer-pattern-va-spring-event]
related: [spring-eventlistener-vs-transactional, java-object-initialization-order]
quiz:
  question: "A hand-written publisher calls 5 listeners in turn; the second one throws. What is the right handling?"
  options:
    - "Let the exception propagate; stopping the publisher is correct"
    - "Hold a lock while calling listeners so the list cannot change"
    - "Catch each listener's error, log it, and keep calling the rest"
    - "Unregister all listeners after the first failure"
  answer: 2
  why: "Isolate each listener's failure so one broken listener does not block the others. Calling callbacks while holding a lock is its own trap (deadlocks); iterating over a copy of the list is the right fix."
---

## Short answer

**Observer** lets a publisher **notify many listeners about a change without knowing who they are**: adding a new reaction doesn't touch the publisher. The traps when you write it yourself are **listener errors, slowness and lifecycle**.

```mermaid
flowchart TD
  P["Publisher"] -->|"iterates a copy,<br/>holds no lock"| A["Listener A"]
  P --> B["Listener B throws:<br/>catch, log, continue"]
  P --> C["Slow listener:<br/>runs async"]
  A -->|"never unsubscribes"| X["Memory leak"]
```

**3 points to say:**

1. Observer **decouples the publisher from the reactions**: adding a listener doesn't change the publisher.
2. **Isolate each listener's errors**, iterate over a copy (the list may change mid-loop), **never call callbacks while holding a lock**.
3. Short-lived listeners must **unsubscribe** or they leak; async with ordering needs **one thread, or one queue per key**.

## 1. What does a safe publisher look like?

```java
class PriceFeed {
    private final List<PriceListener> listeners = new CopyOnWriteArrayList<>();
    void subscribe(PriceListener l)   { listeners.add(l); }
    void unsubscribe(PriceListener l) { listeners.remove(l); }
    void publish(Price p) {
        for (var l : listeners) {
            try { l.onPrice(p); }
            catch (RuntimeException e) { log.warn("listener failed", e); }   // isolate failures
        }
    }
}
```

## 2. What's on the publisher checklist?

- **Thread safety**: `CopyOnWriteArrayList` suits read-heavy, write-rare lists and avoids `ConcurrentModificationException` when a listener unsubscribes inside its callback.
- **Failure isolation**: catch each listener's exceptions.
- **Never call callbacks while holding a lock**: deadlock-prone if a listener calls back into the publisher.
- **Don't subscribe in a constructor** (`subscribe(this)`): it leaks a half-built object; use a factory or `@PostConstruct`.
- **Immutable events** so listeners can't modify each other's data.

## 3. Where do memory leaks come from?

A **long-lived** publisher (a singleton) holds **strong references** to **short-lived** listeners (per session, per screen): the listener and everything it points to can't be collected.

- **Investigate**: a heap dump (Eclipse MAT), "path to GC roots" from the leaked object; it usually goes through the listener list.
- **Fix**: have `subscribe` return a `Subscription` to `close()` (try-with-resources or tied to a lifecycle). `WeakReference` can work but isn't reliable as the main mechanism.

## 4. How do you notify asynchronously while keeping order?

| Approach | Ordering | Speed |
|---|---|---|
| A **single-thread** executor (FIFO) | preserved | the publisher returns immediately |
| A multi-thread pool | reordered | faster |
| One queue per key (like a Kafka partition) | preserved per key | parallel across keys |

The queue must be **bounded**; on shutdown call `shutdown()` + `awaitTermination()`.

## Follow-up questions

- **What should you use in Spring?** `ApplicationEventPublisher` + `@EventListener` instead of writing your own.
- **The downside of observers?** Hidden control flow; hard to answer "who reacts to this event"; you need clear logging/tracing.
- **How does it differ from pub/sub via a broker?** Observer is in-process; a broker is durable, retries, and serves many services.
- **Trap:** "Observers are naturally asynchronous." By default listeners run synchronously on the publisher's thread.
