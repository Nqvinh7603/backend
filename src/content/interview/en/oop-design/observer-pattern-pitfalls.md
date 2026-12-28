---
title: "What problem does the Observer pattern solve, and what pitfalls must a publisher avoid?"
level: mid
access: pro
order: 560
subtopic: behavioral-patterns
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
  wrong:
    - "If the publisher stops, the three listeners after it never get the event, though they have nothing to do with the error."
    - "A lock does nothing about the exception, and calling callbacks while holding it invites deadlock. Iterating over a copy is enough."
    - "One listener failing once is no reason to cut the other four off from every later event."
---

## Short answer

A publisher announces a change to many listeners without knowing who they are. If you write one yourself, plan for listeners that throw, run slowly or forget to unsubscribe.

```mermaid
flowchart TD
  P["Publisher"] -->|"iterates a copy,<br/>holds no lock"| A["Listener A"]
  P --> B["Listener B throws:<br/>catch, log, continue"]
  P --> C["Slow listener:<br/>runs async"]
  A -->|"never unsubscribes"| X["Memory leak"]
```

**3 points to say:**

1. One failing listener must not block the others.
2. Never call listeners while holding a lock.
3. Short-lived listeners must unsubscribe.

## 1. The second listener throws and the next three hear nothing

A price has changed and the publisher calls five listeners in turn. Without a `try/catch`, the error in the second one cuts the loop short and the remaining three still hold the old price. So each call gets its own wrapper:

```java
private final List<PriceListener> listeners = new CopyOnWriteArrayList<>();
void publish(Price p) {
    for (var l : listeners) {
        try { l.onPrice(p); }
        catch (RuntimeException e) { log.warn("listener failed", e); }   // isolate failures
    }
}
```

`CopyOnWriteArrayList` lets the loop run over a snapshot of the list. A listener that unsubscribes halfway through causes no `ConcurrentModificationException`.

## 2. Holding a lock while calling listeners invites deadlock

You don't know what a listener does inside. It may wait for another thread, which in turn needs the very lock you hold, and both stand still. Take the copy, release the lock, then make the calls.

Events should be immutable, so an earlier listener can't change what a later one sees. Don't subscribe `this` inside a constructor either, since an event may arrive before the object is fully built.

## 3. Sessions end but memory keeps growing

The publisher lives as long as the app and still points at listeners from old sessions, so the GC can't collect them. Have `subscribe` return something with a `close()` method and call it when the session ends.

Move slow listeners to an executor. A pool with several threads can deliver events out of order; if order matters, use a single-thread executor or one queue per key.

## Follow-up questions

- **What to use in Spring?** `ApplicationEventPublisher` + `@EventListener` instead of writing your own.
- **How is it different from a broker like Kafka?** Observer runs inside one process; a broker stores events durably, can replay them, and serves many services.
- **Trap:** By default listeners run right on the publisher's thread. Assume it is asynchronous and one listener that takes 2 seconds holds the request for 2 more seconds.
