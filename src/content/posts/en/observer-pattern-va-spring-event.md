---
title: "Observer: from a listener list to Spring events and an outbox"
description: "Refactor a network manager that calls its subscriber directly into Observer, reproduce four ways a publisher breaks (self-unsubscribing listeners, exceptions, leaks, threads), write a sturdier publisher, then move to Spring: @EventListener, @TransactionalEventListener, and when you need a message broker with an outbox."
date: 2026-11-18
area: oop-design
level: mid
kind: concept
series: backend-advanced
tags: [observer-pattern, spring-events, transactional-event-listener, memory-leak, outbox-pattern]
---

> **Design patterns through refactoring** series: [1. Strategy](/en/posts/design-pattern-qua-refactor) · [2. Template Method and composition](/en/posts/template-method-va-composition) · **3. Observer and Spring events** · [4. Adapter and Factory](/en/posts/adapter-va-factory-pattern)

[Part 1](/en/posts/design-pattern-qua-refactor) split a mobile app's data sync into strategies but left a question open: **who** swaps the strategy when the network flaps? Observer's answer: the object that owns the state notifies whoever cares. This post builds a publisher that survives a real app, then shows when a Spring event is enough and when you need a broker with an outbox.

:::summary
- The publisher only knows a listener interface and calls it when the state **actually changes**; new subscribers don't touch the publisher.
- A naive publisher breaks four ways: self-unsubscribing, throwing, never unsubscribing (a leak), not thread-safe.
- Fixes: `CopyOnWriteArrayList`, try/catch per listener, `subscribe` returns an `AutoCloseable` handle, never `subscribe(this)` in a constructor.
- `@EventListener` runs in the same transaction; `@TransactionalEventListener(AFTER_COMMIT)` runs after the commit but is **not durable**.
- In-process events decouple code, a broker + outbox decouples systems.
- Trap #1: publishing to Kafka inside the database transaction is a dual write; the fix is a transactional outbox.

**Picture it:** the publisher is a text-message hotline that only keeps a contact list; whoever wants out must unsubscribe, or it keeps texting forever.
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

## 1. v0: the publisher calls the subscriber directly

**Key idea:** the network class holds a reference to the sync class and plugs in strategies itself, so everything is glued together.

| Problem with `NetworkManagerV0` (repo comments) | Meaning |
| --- | --- |
| Tight coupling | Depends on the sync class and the strategy classes |
| Hard-coded notification logic | "What to do when the network changes" lives in the publisher, not in the classes that care |
| Adding a subscriber means editing the publisher | A "you're offline" banner or the photo uploader both require editing `NetworkManagerV0` |

## 2. v1: a subscriber list, notified on change

**Key idea:** flip the dependency: the publisher only knows `NetworkListener` and notifies only when the value differs.

The repo's v1: `NetworkManager` has `subscribe`/`unsubscribe`; `DataSyncManager` swaps its strategy in `update`. Pros: new subscribers without touching the publisher, relationships set up at runtime. Con: call order isn't what you'd expect.

```mermaid
sequenceDiagram
  participant OS as Operating system
  participant NM as NetworkMonitor
  participant DS as DataSyncManager
  participant UI as OfflineBanner
  DS->>NM: subscribe(this)
  UI->>NM: subscribe(this)
  OS->>NM: setOnline(false)
  NM->>DS: onChange(false)
  DS->>DS: switch to LocalSync
  NM->>UI: onChange(false)
  UI->>UI: show banner
  OS->>NM: setOnline(false)
  Note over NM: unchanged, no notification
```

The naive version many people write (close to the repo):

```java
interface NetworkListener { void onChange(boolean online); }

static final class NaiveNetworkMonitor {
    private final List<NetworkListener> listeners = new ArrayList<>();
    private boolean online;
    void subscribe(NetworkListener l) { listeners.add(l); }
    void unsubscribe(NetworkListener l) { listeners.remove(l); }
    void setOnline(boolean value) {
        if (online == value) return;                 // notify on change only
        online = value;
        for (NetworkListener l : listeners) l.onChange(value);
    }
}
```

It works in a demo, but fails in four ways in a real app.

## 3. Four ways Observer breaks, reproduced

**Key idea:** four scenarios run for real, each breaking a different way.

| Scenario | Consequence |
| --- | --- |
| A listener unsubscribes itself while notified | Silent skip or `ConcurrentModificationException` |
| The banner throws `IllegalStateException` | The sync manager is never notified |
| 1000 screens subscribe, never unsubscribe | 1000 listeners still held: memory leak |
| Synchronous notification, several threads | A slow listener blocks the publisher |

:::pitfall[A listener unsubscribing during notification makes ArrayList skip the next listener or throw CME]{level=mid}
Two listeners: removing element 0 makes the size 1, the iterator is already at position 1, so `hasNext()` returns false and the loop ends **silently**. Three: `next()` throws CME. Fix: iterate over a snapshot (`CopyOnWriteArrayList`).
:::

:::pitfall[Lapsed listener: forgetting to unsubscribe is a memory leak]{level=mid}
A long-lived publisher holds the listener, the listener (a lambda, an inner class) holds its enclosing object: the GC can't collect it. Fix: `subscribe` returns an `AutoCloseable` handle, closed with the lifecycle (`try-with-resources`, `@PreDestroy`, `onDestroy`).
:::

**Ordering and threads:** notification order depends on initialisation order, so don't rely on it; a slow listener blocks whichever thread called `setOnline`.

::::deep[Code and output of the reproduced scenarios]
A listener unsubscribing itself (one that "only needs to know the first time we're online"):

```java
var naive = new NaiveNetworkMonitor();
boolean[] syncNotified = {false};
NetworkListener once = new NetworkListener() {
    public void onChange(boolean online) { naive.unsubscribe(this); }
};
naive.subscribe(once);
naive.subscribe(online -> syncNotified[0] = true);
naive.setOnline(true);
System.out.println("naive, 2 listeners: no exception, sync notified = " + syncNotified[0]);
// add a third listener to the same scenario and you get ConcurrentModificationException
```

```
naive, 2 listeners: no exception, sync notified = false
naive, 3 listeners: ConcurrentModificationException
```

A throwing listener: the exception propagates out of the loop and out of `setOnline`, so the sync manager behind it never learns the network changed.

```
naive: sync manager never notified (banner widget crashed)
```

Nobody unsubscribes (each screen subscribes when it opens, never unsubscribes when it closes):

```java
var naive3 = new NaiveNetworkMonitor();
for (int screen = 0; screen < 1_000; screen++) {
    byte[] screenState = new byte[10_000];       // captured by the lambda
    naive3.subscribe(online -> { if (screenState.length < 0) System.out.println(); });
}
```

```
naive: listeners still referenced after closing 1000 screens = 1000
```

**Measured results and details.** Scenario 1: with 2 listeners the next listener is **never called** (no error), with 3 you get `ConcurrentModificationException`: a silent skip or a broken loop. Scenario 2: a UI bug breaks data sync; the throwing listener is the first one (the banner). Scenario 4: synchronous notification, `ArrayList` and the `online` field aren't thread-safe; the state isn't safe when another thread reports network changes. With an `ArrayList`, notification order is registration order. A `WeakReference` is only a safety net: a lambda nobody else holds gets collected immediately, which easily becomes the opposite bug. Also: the publisher iterates the `ArrayList` with for-each and a listener calls `unsubscribe`. The silent case is more dangerous than CME. A snapshot is a copy; `CopyOnWriteArrayList` (cheap for many reads and few writes) fits a listener list exactly. Lapsed listener: the long-lived publisher is a singleton or a bean; the enclosing object can be a screen, a request, a whole object graph; if nobody unsubscribes, every notification still calls into "dead" objects. Scenario 3: screens never unsubscribe on close. The repo misses the slow-listener and threading problems.
::::

## 4. A sturdier publisher

**Key idea:** snapshot, isolate each listener's errors, return an unsubscribe handle, register from outside the constructor.

```java
static final class NetworkMonitor {
    private final List<NetworkListener> listeners = new CopyOnWriteArrayList<>();
    private volatile boolean online;

    /** Returns a handle; closing it unsubscribes. */
    AutoCloseable subscribe(NetworkListener l) {
        listeners.add(l);
        l.onChange(online);                          // late subscribers get the current state
        return () -> listeners.remove(l);
    }

    synchronized void setOnline(boolean value) {
        if (online == value) return;
        online = value;
        for (NetworkListener l : listeners) {        // iterates over a snapshot
            try {
                l.onChange(value);
            } catch (RuntimeException e) {           // one bad listener must not starve the rest
                System.out.println("  listener failed: " + e.getMessage());
            }
        }
    }
}
```

The same three scenarios again (the 1000 screens now use `try-with-resources`): the sync manager still gets notified, and only 2 listeners remain.

```
hardened: going online
  listener failed: banner widget crashed
  sync sees online=true
hardened: listeners left = 2
hardened: listeners after 1000 screens = 2
```

One more bug in the repo: `DataSyncManager` calls `networkManager.subscribe(this)` **inside its own constructor**; notify right away (or from another thread) and the listener runs on a half-initialised object.

::::deep[javac 21's this-escape warning]
:::til[JDK 21 warns about constructors that leak this]{level=mid}
Since JDK 21, `javac -Xlint:this-escape` warns when the constructor of a public, extensible class may hand `this` to outside code before initialisation finishes, which is exactly `subscribe(this)`. I tried it with a class that registers itself before assigning a field: javac reports `[this-escape] possible 'this' escape before subclass is fully initialized`. Fix: register from outside after construction (a `create()` factory method or the wiring code), or use `@PostConstruct` in Spring.
:::
::::

## 5. Observer in Spring: events, transactions and message brokers

**Key idea:** `ApplicationEventPublisher` is the publisher, `@EventListener` the subscriber; the real question is inside the transaction or after the commit.

Publishing an event after a successful booking (Spring code, not run for this post):

```java
public record BookingCreated(long bookingId, long homestayId, String requestId) {}

@Service
@RequiredArgsConstructor
public class BookingService {
    private final ApplicationEventPublisher events;
    private final BookingRepository bookings;

    @Transactional
    public Booking book(BookingRequest request) {
        Booking booking = bookings.save(/* ... */);
        events.publishEvent(new BookingCreated(booking.getId(), booking.getHomestayId(), request.requestId()));
        return booking;
    }
}

@Component
class BookingEmailListener {
    @TransactionalEventListener(phase = TransactionPhase.AFTER_COMMIT)
    void onBooked(BookingCreated event) {
        // runs only if the booking transaction committed
    }
}
```

:::tradeoff[A listener inside the transaction or after the commit]{level=senior}
| | `@EventListener` | `@TransactionalEventListener(phase = AFTER_COMMIT)` |
| --- | --- | --- |
| Runs | **Synchronously, on the same thread, in the same transaction** | Only after a successful commit |
| Fits | Work that **must** succeed with the business change (audit) | Telling the outside: email, cache, Kafka |
| Price | A failing listener rolls back the whole booking | Not durable; database writes need a new transaction |

If it can't be lost, use an outbox. Listener order: trust only `@Order`.
:::

**Dual write:** the repo's v2 booking flow publishes to Kafka in the `postProcess` hook, **inside** the transaction; a failed commit leaves a ghost event, publishing after the commit loses the event on a crash. The fix: a **transactional outbox**, writing the event to an `outbox` table in the same transaction and letting another process push it to the broker ([Idempotency in distributed systems](/en/posts/idempotency-trong-he-thong-phan-tan), [Message brokers and how to choose one](/en/posts/message-broker-va-cach-chon)).

:::tradeoff[Hand-written Observer, Spring events, or a message broker]{level=senior}
| Tool | Use when | Cost |
| --- | --- | --- |
| Hand-written Observer | UI, an SDK, a library | You own thread safety, errors, lifecycles |
| Spring `ApplicationEvent` | Decoupling modules inside one service | One JVM, not durable, no retries |
| Broker (Kafka, RabbitMQ) + outbox | Other services, durability, retries | Infrastructure, latency, consumers must be idempotent |

Don't use Kafka to let two classes in the same service talk.
:::

In DDD these are **domain events** (`BookingConfirmed`, `SeatsReleased`): [DDD and package structure](/en/posts/ddd-va-cau-truc-package).

::::deep[AFTER_COMMIT, brokers and domain events]
:::pitfall[An AFTER_COMMIT listener isn't durable: a crash after commit loses its work]{level=senior}
An AFTER_COMMIT listener runs in memory after the database has committed. If the process dies, gets replaced by a deploy, or the listener throws at that moment, its job (send an email, push to Kafka) is lost with no trace to retry from.

The original transaction is also over, so writing to the database needs a new one (`@Transactional(propagation = REQUIRES_NEW)`; since Spring 6.1 a plain `@Transactional` on such a listener is rejected at startup). Use AFTER_COMMIT for work you can afford to lose; use an outbox for work you can't.
:::

- `@EventListener` is synchronous by default; if the listener throws, `book`'s transaction rolls back. Add `@Async` to an AFTER_COMMIT listener if the request shouldn't wait; `@Order` sets the order between listeners of the same event, and without it, don't rely on any order. An audit row or a summary table in the same database fits inside the transaction; AFTER_COMMIT runs only once the data definitely exists, and listener failures don't affect the booking.
- Rule of thumb: work tied to data correctness goes inside the transaction; "telling the outside world" goes after the commit.
- A dual write is writing to two systems without a shared transaction. If the commit fails, an event has gone out for a booking that doesn't exist.
- `@EventListener` inside the transaction sees uncommitted data and joins the transaction: good for a mandatory check, bad if a failed email loses the booking. A slow listener holds locks longer.
- AFTER_COMMIT isn't durable: a crash at that moment loses the work.
- Spring `ApplicationEvent` decouples modules, e.g. booking doesn't need to know about the email module; synchronous by default and can be tied to the transaction. A hand-written Observer needs no framework.
- A hand-written Observer fits a small object graph. A broker also fits several independent consumers or load buffering. Rule of thumb: in-process events to decouple code, a broker to decouple systems. At-least-once delivery means duplicates are possible; a broker is also harder to debug.
- Domain events: the aggregate records them, the application service publishes them after saving, and other bounded contexts listen.
::::

## Exercises

### Exercise 1: Notify asynchronously but keep the order

Task: the `NetworkMonitor` in section 4 notifies synchronously, so a slow listener blocks the thread reporting network status. Change it so the publisher returns immediately, every listener still receives the changes **in the order they happened**, and shutting down delivers whatever is still queued.

::::deep[Solution to Exercise 1: a single-thread executor as a FIFO queue]
```java
static final class AsyncNetworkMonitor implements AutoCloseable {
    private final List<NetworkListener> listeners = new CopyOnWriteArrayList<>();
    // one thread = events are delivered in the order they were published
    private final ExecutorService delivery = Executors.newSingleThreadExecutor(
            Thread.ofPlatform().name("network-events").daemon().factory());
    private boolean online;

    AutoCloseable subscribe(NetworkListener l) {
        listeners.add(l);
        return () -> listeners.remove(l);
    }

    synchronized void setOnline(boolean value) {
        if (online == value) return;
        online = value;
        delivery.execute(() -> {
            for (NetworkListener l : listeners) {
                try { l.onChange(value); }
                catch (RuntimeException e) { System.out.println("listener failed: " + e.getMessage()); }
            }
        });
    }

    @Override public void close() throws InterruptedException {
        delivery.shutdown();                                     // let queued events drain
        if (!delivery.awaitTermination(5, TimeUnit.SECONDS)) delivery.shutdownNow();
    }
}
```

One listener sleeps 50 ms per call, and the publisher flips the status 6 times in a row:

```
publisher returned after 0 ms
[sync:true, banner:true, sync:false, banner:false, sync:true, banner:true, sync:false, banner:false, sync:true, banner:true, sync:false, banner:false]
```

- A multi-threaded pool would be faster but loses ordering ("offline" could arrive before the "online" that happened before it). A single-thread executor is a FIFO queue.
- `newSingleThreadExecutor`'s queue is unbounded, so a very slow listener makes it grow. For state like "online or not" only the latest value matters, so you can coalesce undelivered changes instead of delivering each one.
::::

## Remember

- [ ] Why self-unsubscribing silently skips the next listener with two listeners but throws CME with three.
- [ ] The four ways a naive publisher breaks and the fix for each.
- [ ] Never `subscribe(this)` in a constructor.
- [ ] Choose `@EventListener` or `@TransactionalEventListener(AFTER_COMMIT)`, and know why the latter isn't durable.
- [ ] What a dual write is and how an outbox solves it.
- [ ] Notify asynchronously while keeping the order.

## Useful phrases for interviews

- "The publisher depends only on the listener interface, so adding a subscriber never touches it."
- "We iterate over a snapshot and isolate each listener's exceptions, so one bad listener can't starve the others."
- "Forgetting to unsubscribe is the lapsed listener problem; subscribe returns a handle that we close with the component's lifecycle."
- "In-process events decouple code; a broker with an outbox decouples systems."
- "An AFTER_COMMIT listener isn't durable, so anything we can't lose goes through the outbox."
- "A single-thread executor keeps the order of notifications without blocking the publisher."
