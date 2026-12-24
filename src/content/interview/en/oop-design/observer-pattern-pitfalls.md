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

**Observer** lets a publisher **announce a change to many listeners without knowing who they are**. The traps are **errors, slowness and listener lifecycle**.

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

## 1. What does a safe publisher look like?

Like a neighbourhood loudspeaker: it broadcasts once and every house with a radio on hears it; one broken radio doesn't cut the news for everyone.

```java
private final List<PriceListener> listeners = new CopyOnWriteArrayList<>();
void publish(Price p) {
    for (var l : listeners) {
        try { l.onPrice(p); }
        catch (RuntimeException e) { log.warn("listener failed", e); }   // isolate failures
    }
}
```

## 2. A publisher checklist?

- **Iterate a copy** (`CopyOnWriteArrayList`): a listener unsubscribing mid-loop causes no error.
- **Hold no lock while calling listeners**: a listener calling back into the publisher can deadlock.
- **Immutable events**, so listeners can't change each other's view.
- **Don't subscribe `this` in a constructor**: it leaks a half-built object.

## 3. Memory leaks and ordering?

- **Leak**: a long-lived publisher holds short-lived listeners (per screen, per session) so they're never collected. Have `subscribe` return something you can `close()`.
- **Async but ordered**: use a single-thread executor, or one queue per key; a multi-thread pool reorders events.

## Follow-up questions

- **What to use in Spring?** `ApplicationEventPublisher` + `@EventListener` instead of writing your own.
- **How is it different from a broker like Kafka?** Observer runs inside one process; a broker is durable, retries, and serves many services.
- **Trap:** "Observer is naturally asynchronous." By default listeners run right on the publisher's thread.
