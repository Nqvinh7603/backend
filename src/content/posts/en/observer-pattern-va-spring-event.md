---
title: "Observer: from a listener list to Spring events and an outbox"
description: "Refactor a network manager that calls its subscriber directly into Observer, reproduce four ways a publisher breaks (self-unsubscribing listeners, exceptions, leaks, threads), write a sturdier publisher, then move to Spring: @EventListener, @TransactionalEventListener, and when you need a message broker with an outbox."
date: 2026-11-18
area: oop-design
level: mid
access: pro
kind: concept
series: backend-advanced
tags: [observer-pattern, spring-events, transactional-event-listener, memory-leak, outbox-pattern]
---

> **Design patterns through refactoring** series: [1. Strategy](/en/posts/design-pattern-qua-refactor) · [2. Template Method and composition](/en/posts/template-method-va-composition) · **3. Observer and Spring events** · [4. Adapter and Factory](/en/posts/adapter-va-factory-pattern)

:::summary
```mermaid
flowchart LR
  P["Publisher<br/>knows only an interface"] --> L1["DataSyncManager"]
  P --> L2["OfflineBanner"]
  P -.->|"new subscriber,<br/>publisher unchanged"| L3["PhotoUploader"]
  B["BookingService"] -->|"AFTER_COMMIT"| E["Email: not durable"]
  B -->|"outbox"| K["Kafka: durable"]
```

- The publisher knows only the listener interface and notifies when state **actually changes**; adding subscribers doesn't touch the publisher.
- The naive version breaks four ways: self-unsubscribing listeners, exceptions, forgotten unsubscribes (leaks), no thread safety.
- Fixes: `CopyOnWriteArrayList`, try/catch per listener, `subscribe` returning an `AutoCloseable` handle, no `subscribe(this)` in a constructor.
- `@EventListener` runs in the same transaction; `@TransactionalEventListener(AFTER_COMMIT)` runs after commit but is **not durable**.
- In-process events decouple code; a broker + outbox decouples systems.

**Read on if:** you're about to send email or push to Kafka from a Spring event listener.
:::

::::sheet
### What Observer is
The publisher only knows a **listener interface**; anyone interested subscribes. When the state **really changes**, it calls each listener in turn. Adding a subscriber doesn't touch the publisher.

```mermaid
sequenceDiagram
  participant NM as NetworkMonitor
  participant DS as DataSync
  participant UI as Banner
  DS->>NM: subscribe
  UI->>NM: subscribe
  NM->>DS: onChange(false)
  NM->>UI: onChange(false)
```

### Four ways a naive publisher breaks
An `ArrayList` plus a for loop works in a demo but breaks in a real app.

| Scenario | Result |
| --- | --- |
| Listener unsubscribes itself | silent skip or CME |
| One listener throws | later listeners never run |
| Nobody unsubscribes | memory leak |
| Synchronous notify, many threads | a slow listener blocks the publisher |

### A sturdier publisher
Iterate over a **snapshot**, catch errors **per listener**, return a handle to unsubscribe.

```java
List<L> ls = new CopyOnWriteArrayList<>();
AutoCloseable subscribe(L l) {
    ls.add(l);
    return () -> ls.remove(l);
}
for (L l : ls) {
    try { l.onChange(v); }
    catch (RuntimeException e) { log(e); }
}
```

### Spring events and transactions
`@EventListener` runs **synchronously, on the same thread, in the same transaction**: a failing listener rolls back. `@TransactionalEventListener(AFTER_COMMIT)` runs only after a successful commit, but is **not durable**.

- Work tied to data correctness: inside the transaction
- Telling the outside (email, cache): after commit
- Must not be lost: transactional outbox
- Listener order: only trust `@Order`

### Choosing the tool
In-process events **decouple code**; a broker **decouples systems**.

| Tool | When |
| --- | --- |
| Hand-written Observer | UI, SDKs, small libraries |
| Spring events | modules inside one service |
| Broker + outbox | other services, durability, retries |

### Remember
- Notify only when the value actually changes.
- `CopyOnWriteArrayList`: cheap with many reads, few writes.
- Never `subscribe(this)` inside a constructor.
- AFTER_COMMIT: crash at that moment and the work is lost.
### Interview points
- What does Observer solve? → The publisher doesn't depend on concrete subscribers.
- Where does `@EventListener` run? → Synchronously, same thread, same transaction.
- What's wrong with publishing to Kafka inside a DB transaction? → Dual write: ghost or lost events.
### Common mistakes
- Iterating an `ArrayList` while a listener removes itself, skipping the next one.
- Using Kafka so two classes in the same service can talk.
- Trusting `WeakReference` against leaks: a lambda may be collected immediately.
::::

## 1. The problem

`NetworkManager` calls `DataSyncManager` directly and sets its sync strategy itself. Adding an offline banner means editing it. After switching to a listener list, one exception from the banner means the sync manager never learns the network is down; opening and closing 1,000 screens leaves 1,000 listeners in memory.

## 2. Key idea

**Observer** inverts the dependency: the publisher (which owns the state) knows only a `NetworkListener` interface, and whoever cares subscribes. The publisher is like an SMS gateway that only keeps a contact list: if you don't want messages, you unsubscribe, or it keeps texting forever.

The naive version (an `ArrayList` and a `for` loop calling each listener) works in a demo but breaks four ways:

| Scenario | Consequence | Fix |
| --- | --- | --- |
| A listener unsubscribes while being notified | 2 listeners: one silently skipped; 3: `ConcurrentModificationException` | iterate over a snapshot (`CopyOnWriteArrayList`) |
| One listener throws | listeners after it are never called | try/catch per listener |
| Forgetting to unsubscribe | the publisher holds the listener, the listener holds its outer object: a **leak** | `subscribe` returns an `AutoCloseable` |
| Synchronous notify, many threads | a slow listener blocks the publisher | a single-thread executor if order matters |

One more bug: `subscribe(this)` **inside a constructor** leaks a half-built object. JDK 21's `javac -Xlint:this-escape` catches it.

### 2.1 In Spring: inside the transaction or after commit?

`ApplicationEventPublisher` is the publisher, `@EventListener` the subscriber.

| Approach | Use when | Don't use when |
| --- | --- | --- |
| `@EventListener` (same thread, same transaction) | work that **must** succeed with the business operation: auditing | a failed email would roll back the booking |
| `@TransactionalEventListener(AFTER_COMMIT)` | outbound work you can lose: email, cache eviction | work that mustn't be lost: an app crash after commit loses it |
| Broker + **transactional outbox** | other services, durability, retries | two classes in the same service talking |

Ordering between listeners: trust only `@Order`. In DDD these are **domain events** (`BookingConfirmed`).

## 3. In Java

```java
static final class NetworkMonitor {
    private final List<NetworkListener> listeners = new CopyOnWriteArrayList<>();
    private volatile boolean online;

    AutoCloseable subscribe(NetworkListener l) {     // close() unsubscribes
        listeners.add(l);
        l.onChange(online);                          // late joiners get the current state
        return () -> listeners.remove(l);
    }

    synchronized void setOnline(boolean value) {
        if (online == value) return;                 // notify only on a real change
        online = value;
        for (NetworkListener l : listeners) {        // iterate over a snapshot
            try { l.onChange(value); }
            catch (RuntimeException e) { log.warn("listener failed", e); }  // don't starve the others
        }
    }
}
// banner throws: sync still sees online=true; 1000 screens with try-with-resources: 2 listeners left
```

::::deep[Spring events: AFTER_COMMIT and the dual write]
```java
@Transactional
public Booking book(BookingRequest request) {
    Booking booking = bookings.save(/* ... */);
    events.publishEvent(new BookingCreated(booking.getId(), request.requestId()));
    return booking;
}

@TransactionalEventListener(phase = TransactionPhase.AFTER_COMMIT)
void onBooked(BookingCreated event) { /* runs only if committed */ }
```

- An AFTER_COMMIT listener runs in memory after the commit; if the process dies, a deploy replaces it or the listener throws at that moment, the work is lost without a trace. Writing to the DB from it needs `REQUIRES_NEW`; since Spring 6.1, a plain `@Transactional` on such a listener is rejected at startup.
- **Dual write**: publishing to Kafka inside the transaction creates ghost events when the commit fails; publishing after commit loses events on a crash. The fix is writing the event to an `outbox` table in the same transaction, a relay pushing it to the broker, and idempotent consumers.
- **Asynchronous notify that keeps order**: one `newSingleThreadExecutor` is a FIFO queue; a multi-thread pool is faster but "offline" can arrive before "online".
::::

## 4. Working with AI

**Delegate to AI:** decoupling modules with Spring events, tests for throwing and self-unsubscribing listeners.

**Check yourself:**

- [ ] The listener list is a `CopyOnWriteArrayList` or iterated as a copy.
- [ ] Each listener is wrapped in try/catch; one failure doesn't block the rest.
- [ ] Every `subscribe` has a lifecycle-bound way out (`close`, `@PreDestroy`).
- [ ] Work that mustn't be lost isn't in an AFTER_COMMIT listener; there's an outbox.
- [ ] No `subscribe(this)` in a constructor.

## 5. Exercises

### Exercise 1: Review "send to Kafka when a booking succeeds"

AI wrote `@EventListener void onBooked(BookingCreated e) { kafka.send("bookings", e); }`, noting "only sent when the booking succeeds". True? Name the failure scenarios and fix it.

::::deep[Solution to Exercise 1]
- `@EventListener` runs **inside** `book`'s transaction. If Kafka accepts the event and the commit then fails (constraint violation, timeout), there's an event for a booking that doesn't exist. If Kafka fails, the exception rolls back the booking.
- Switching to AFTER_COMMIT isn't enough: an app crash between commit and `send` loses the event.
- Fix: write to an `outbox` in the same transaction, a relay pushes to Kafka; consumers are idempotent on `bookingId`. Tests: force the commit to fail after publishing and assert no message; kill the relay mid-way and assert the message arrives after restart.
::::

### Exercise 2: Asynchronous notify that keeps order

`NetworkMonitor` notifies synchronously, so a 50 ms listener blocks the thread reporting network changes. AI proposes `Executors.newFixedThreadPool(4)` for delivery. What's wrong? Propose a way to keep order and deliver everything on shutdown.

::::deep[Solution to Exercise 2]
- Four threads run in parallel, so order is lost: "offline" can reach a listener before the "online" that happened earlier, and listeners see the wrong state.
- Use `newSingleThreadExecutor`: one thread is a FIFO queue, and the publisher returns immediately. On shutdown: `shutdown()` then `awaitTermination(5, SECONDS)` so queued events finish.
- An unbounded queue grows if a listener is too slow. For state like "online or not", only the latest value matters, so undelivered changes can be coalesced.
::::

## Summary

- The publisher knows only an interface; it notifies on real changes.
- Snapshot iteration, try/catch per listener, an unsubscribe handle.
- No `subscribe(this)` in a constructor.
- `@EventListener` shares the transaction; AFTER_COMMIT runs after it but isn't durable.
- Work that mustn't be lost goes through an outbox and a broker.

Next: [Part 4: Adapter and Factory](/en/posts/adapter-va-factory-pattern).

## Useful phrases for interviews

- "The publisher depends only on the listener interface, so adding a subscriber never touches it."
- "We iterate over a snapshot and isolate each listener's exceptions, so one bad listener can't starve the others."
- "Forgetting to unsubscribe is the lapsed listener problem; subscribe returns a handle that we close with the component's lifecycle."
- "In-process events decouple code; a broker with an outbox decouples systems."
- "An AFTER_COMMIT listener isn't durable, so anything we can't lose goes through the outbox."
- "A single-thread executor keeps the order of notifications without blocking the publisher."
