---
title: "What problem does the Observer pattern solve, and what pitfalls must a publisher avoid?"
level: mid
access: pro
order: 220
tags: [observer, behavioral-pattern, concurrency]
posts: [observer-pattern-va-spring-event]
related: [spring-eventlistener-vs-transactional, java-object-initialization-order]
---

## Short answer

Observer lets one object (subject/publisher) notify many listeners of changes without knowing who they are, so the publisher doesn't depend on each reaction — adding a new reaction doesn't require editing it. The main pitfalls when you write one yourself: the listener list modified during iteration, one listener's exception breaking the rest, slow listeners blocking the publisher, and listeners never unregistered causing memory leaks.

## Deep dive

```java
class PriceFeed {
    private final List<PriceListener> listeners = new CopyOnWriteArrayList<>();
    void subscribe(PriceListener l)   { listeners.add(l); }
    void unsubscribe(PriceListener l) { listeners.remove(l); }
    void publish(Price p) {
        for (var l : listeners) {
            try { l.onPrice(p); }
            catch (RuntimeException e) { log.warn("listener failed", e); } // isolate failures
        }
    }
}
```

### Publisher checklist
- **Thread safety**: `CopyOnWriteArrayList` suits read-heavy, write-rare lists and avoids `ConcurrentModificationException` when a listener unsubscribes during its callback.
- **Failure isolation**: catch each listener's exceptions.
- **Never invoke callbacks while holding a lock** — deadlocks if a listener calls back into the publisher.
- **Don't register in the constructor** (`subscribe(this)`): it leaks a half-built object; use a factory or `@PostConstruct`.
- **Immutable event data** so listeners can't modify each other's view.

### Memory leaks
A long-lived publisher (singleton) holds strong references to short-lived listeners (per session, per screen) → the listener and everything it references can't be collected. Investigate: heap dump (Eclipse MAT), look at "path to GC roots" from the leaked object, usually through the listener list. Fix: always return a `Subscription` to `close()` (with `try-with-resources` or tied to a lifecycle), or `WeakReference` (not reliable as the main fix).

### Async notification that preserves order
Hand events to a **single-thread** executor (FIFO): the publisher returns immediately and order is preserved. A multi-thread pool is faster but reorders. If you need per-key ordering, use one queue per key (like Kafka partitions). The queue must be bounded; on shutdown call `shutdown()` + `awaitTermination()`.

## Tips & follow-ups

- In Spring, use `ApplicationEventPublisher` + `@EventListener` instead of rolling your own.
- Observer hides control flow: "who reacts to this event?" is hard to debug — log/trace clearly.
- Senior angle: distinguish in-process observers from pub/sub over a broker (durable, retries, many services).
- **Common misconception:** "Observer is naturally asynchronous." By default listeners run synchronously on the publisher's thread.
