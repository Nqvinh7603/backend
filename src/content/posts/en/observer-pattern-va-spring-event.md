---
title: "Observer: from a listener list to Spring events and an outbox"
description: "The offline banner throws a small error, and the sync component never learns that the network is gone. We go from a hand-written listener list to Spring events, and then to telling Kafka about a booking without losing any events."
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
With Observer, the sender knows only an interface, and whoever is interested subscribes. Any listener can fail or forget to unsubscribe, so the sender has to survive both. In Spring, `AFTER_COMMIT` waits until the data is saved but loses the work if the app dies at that moment, and work that must not be lost goes into an outbox table.
:::

::::sheet
### What the Observer pattern is
The publisher only knows a listener interface, and anyone interested subscribes. When the state changes it calls each listener in turn, so new subscribers need no change to the publisher.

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

### Four bugs when a publisher loops over an ArrayList
A `for` loop over an `ArrayList` works in a demo but has four bugs in a real app.

| Scenario | Result |
| --- | --- |
| Listener unsubscribes itself | skipped listener or `ConcurrentModificationException` |
| One listener throws | later listeners never run |
| Listener never unsubscribes | memory leak |
| Synchronous calls, many threads | a slow listener blocks the publisher |

### A safe publisher with CopyOnWriteArrayList
The publisher iterates over a **snapshot**, catches errors per listener and returns an object used to unsubscribe.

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

### @EventListener and @TransactionalEventListener
`@EventListener` runs in the current transaction, so a failing listener rolls it back. `@TransactionalEventListener(AFTER_COMMIT)` runs only after the commit, but loses the event if the app dies then.

- Write audit records inside the transaction.
- Send email and clear caches after commit.
- Use a **transactional outbox** for events you can't lose.
- Set listener order with `@Order`.

### Choosing Observer, Spring events or a message broker
Spring events separate modules inside one service, while a broker separates services.

| Tool | When |
| --- | --- |
| Hand-written Observer | UI, SDKs, small libraries |
| Spring events | modules inside one service |
| Broker + outbox | other services, durability, retries |

### Remember
- Notify only when the value actually changes.
- `CopyOnWriteArrayList` suits many reads and few writes.
- Never call `subscribe(this)` inside a constructor.
- An `AFTER_COMMIT` listener loses its work if the app dies right after the commit.
### Interview points
- What does Observer solve? → The publisher doesn't depend on concrete subscribers.
- Where does `@EventListener` run? → Synchronously, same thread, same transaction.
- What's wrong with publishing to Kafka inside a DB transaction? → It is a dual write, so events can be lost or sent for a rolled-back booking.
### Common mistakes
- Iterating an `ArrayList` while a listener removes itself, skipping the next one.
- Using Kafka between two classes in the same service.
- Using `WeakReference` to prevent leaks, when a lambda may be collected immediately.
::::

`NetworkManager` knows when the network drops and calls `DataSyncManager` directly, so adding an offline banner or a photo uploader means editing it each time. The team switches to Observer: whoever wants to know subscribes to a list, and `NetworkManager` loops over it and calls each listener. Then one day the banner throws an exception. It comes before the sync component, the `for` loop stops there, and the sync component goes on believing the network is up.

## Bugs when looping over listeners in an ArrayList

**Loop over a snapshot of the listeners, catch each one's errors, and give subscribers a way to unsubscribe.**

| Bug with `ArrayList` | Result |
| --- | --- |
| A listener throws | The listeners after it are never called |
| A listener removes itself while being called | With 2 listeners the second is skipped, with 3 you get a `ConcurrentModificationException` |
| Forgetting to unsubscribe | Open and close a screen 1,000 times and 1,000 listeners keep their closed screens in memory |

```java
static final class NetworkMonitor {
    private final List<NetworkListener> listeners = new CopyOnWriteArrayList<>();
    private boolean online;                          // read and written only while holding the lock

    synchronized AutoCloseable subscribe(NetworkListener l) {   // close() unsubscribes
        l.onChange(online);                          // late joiners get the current state
        listeners.add(l);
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

- `CopyOnWriteArrayList` copies the whole array on every add or remove, which suits a list that changes rarely and gets called often.
- `subscribe` returns an `AutoCloseable`. Call `close()` when the screen closes, or in `@PreDestroy` for a bean.
- Don't call `subscribe(this)` in a constructor, or the listener is called before the object is fully built. From JDK 21, `javac -Xlint:this-escape` warns about it.

Both methods are `synchronized`, or a new subscriber could receive the old state after the new one. The cost is that a slow listener holds the lock and blocks the thread reporting the network. Exercise 2 deals with that.

## @EventListener and @TransactionalEventListener in Spring

**Use `@EventListener` for work that must succeed with the transaction, and `AFTER_COMMIT` for work that waits for the commit, such as emails.**

Spring already has `ApplicationEventPublisher`, so you rarely write the listener list yourself:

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

| Listener | When it runs | Suits |
| --- | --- | --- |
| `@EventListener` | Right at the `publishEvent` line, same thread, same transaction | An audit record. With the email here, a failing mail server rolls the booking back |
| `AFTER_COMMIT` | After the commit | Sending email |

- To write to the database from an `AFTER_COMMIT` listener, open a new transaction with `REQUIRES_NEW`. Since Spring 6.1, a bare `@Transactional` makes the app fail at startup.
- If one listener has to run before another, add `@Order` and don't rely on the order of declaration.

## Using a transactional outbox to avoid losing events

**An `AFTER_COMMIT` listener exists only in memory. Write events that must not be lost to an `outbox` table, in the booking's transaction.**

If a deploy stops the app right after the commit, the event is lost, and nothing records that it should have been sent.

| Event | If it is lost | Use |
| --- | --- | --- |
| Confirmation email | The guest can ask for it again | `AFTER_COMMIT` |
| Telling another service about the booking | The two stay out of step until somebody notices | `outbox` |

Another process reads the `outbox` table and pushes to Kafka. It may push the same event twice, so the receiver has to handle repeats, see [the question on dual writes and the outbox](https://steelreed.com/en/interview/messaging-kafka/kafka-dual-write-outbox/). For two classes in the same service, Spring events are enough and you don't need Kafka.

## Exercises

### Exercise 1: Find the bugs in a Kafka send inside @EventListener

An AI wrote `@EventListener void onBooked(BookingCreated e) { kafka.send("bookings", e); }` and noted "only sent when the booking succeeds". Is that true? Say when it breaks, then fix it.

::::deep[Solution to Exercise 1]
It isn't. `@EventListener` runs inside `book`'s transaction. If Kafka accepts the event and the commit then fails, because of a constraint or a timeout, there is an event for a booking that doesn't exist.

If Kafka is down, there are two cases. When the producer has no metadata yet, `send` blocks for up to 60 seconds (`max.block.ms`) and then throws; the transaction is held open all that time and the booking rolls back. When the failure comes after `send` has returned, it only shows up in a `CompletableFuture` nobody reads: the booking commits and the event is lost.

Switching to `AFTER_COMMIT` still isn't enough, because the app can die between the commit and `send`.

Fix: write to an `outbox` in the same transaction, let another process push to Kafka, and have the receiver skip any `bookingId` it has already handled. Tests: force the commit to fail after publishing and check that no message exists; stop the pushing process midway and check that the message still arrives after a restart.
::::

### Exercise 2: Calling listeners asynchronously in event order

A listener that takes 50 ms makes `NetworkMonitor` block the thread reporting the network. The AI suggests delivering events through `Executors.newFixedThreadPool(4)`. What's wrong with that? How do you keep the order and deliver everything when the app shuts down?

::::deep[Solution to Exercise 2]
Four threads running in parallel lose the order. "Offline" can reach a listener before the "online" that happened earlier, and the listener is left with the wrong state.

Use `newSingleThreadExecutor`: with one thread, events come out in the order they went in, and the sender returns immediately. On shutdown, call `shutdown()` and then `awaitTermination(5, SECONDS)` so the waiting events can finish.

That queue has no limit, so it grows if a listener is too slow. For a state like online or offline only the latest value matters, so merging the undelivered changes is fine too.
::::

## Useful phrases for interviews

- "The publisher depends only on the listener interface, so adding a subscriber never touches it."
- "We iterate over a snapshot and isolate each listener's exceptions, so one bad listener can't starve the others."
- "Forgetting to unsubscribe is the lapsed listener problem; subscribe returns a handle that we close with the component's lifecycle."
- "In-process events decouple code; a broker with an outbox decouples systems."
- "An AFTER_COMMIT listener isn't durable, so anything we can't lose goes through the outbox."
- "A single-thread executor keeps the order of notifications without blocking the publisher."
