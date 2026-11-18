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

[Part 1](/en/posts/design-pattern-qua-refactor) split a mobile app's data sync into strategies (push to the cloud when online, store on the device when offline) but left a question open: **who** swaps the strategy when the network flaps? In the sample code, the app's own `main` has to check the network and plug in a new strategy, again after every change. Observer is the fix: the object that owns the state notifies whoever cares.

This post starts from the course's v0 code, reproduces the ways a simple publisher fails in a real app, rewrites it properly, then moves to how Spring does it (events, transactions) and where a message broker takes over. The code runs on JDK 21; the Spring parts weren't run for this post.

## 1. v0: the publisher calls the subscriber directly

In the sample repo, `NetworkManagerV0` knows the network status and **holds a reference to** `DataSyncManager`. When the network changes, it creates the matching strategy itself and plugs it into the sync manager. The author lists three problems in the comments, which I'll paraphrase:

1. **Tight coupling**: the network class depends directly on the sync class, and on the strategy classes too.
2. **Hard-coded notification logic**: "what to do when the network changes" lives in the network class, not in the classes that care.
3. **Adding a subscriber means editing the publisher**: if an "you're offline" banner or the photo uploader should react too, you edit `NetworkManagerV0`.

## 2. v1: a subscriber list, notified on change

Observer flips the dependency: the publisher only knows a `NetworkListener` interface, keeps a list, and calls each one when the status **actually changes**. Whoever cares subscribes. The repo's v1 does exactly that: `NetworkManager` has `subscribe`/`unsubscribe`, `setStatus` notifies only when the value differs, and `DataSyncManager` implements the subscriber interface and swaps its strategy in `update`. The repo notes two benefits (new subscribers without touching the publisher; relationships set up at runtime) and one drawback (subscribers aren't called in the order you'd expect).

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

The simplest version most people write (and close to the repo's):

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

It works in a demo. It fails in four ways in a real app, and I ran all four.

## 3. Four ways Observer breaks, reproduced

**A listener unsubscribes itself while being notified** (a listener that "only needs to know the first time we're online"):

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

:::pitfall[A listener unsubscribing during notification makes ArrayList skip the next listener or throw CME]{level=mid}
When the publisher iterates an `ArrayList` with for-each and a listener calls `unsubscribe`, the outcome depends on the size. With two listeners: removing element 0 makes the size 1, the iterator is already at position 1, so `hasNext()` returns false and the loop ends **silently**; the second listener is never called. With three or more: `next()` detects the modification and throws `ConcurrentModificationException`. The silent case is the dangerous one. Fix: iterate over a snapshot; the neatest way is `CopyOnWriteArrayList` (cheap for many reads and few writes, which is exactly what a listener list is).
:::

**A listener throws:**

```
naive: sync manager never notified (banner widget crashed)
```

The first listener (the banner widget) throws `IllegalStateException`, which propagates out of the loop and out of `setOnline`, so the sync manager behind it never learns the network changed. A UI bug just broke data sync.

**Nobody unsubscribes** (each screen subscribes when it opens but never unsubscribes when it closes):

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

:::pitfall[Lapsed listener: forgetting to unsubscribe is a memory leak]{level=mid}
A long-lived publisher (a singleton, a bean) holds strong references to every listener, and each listener (usually a lambda or inner class) holds a reference to its enclosing object: a screen, a request, a whole object graph. If nobody calls `unsubscribe`, the GC can't collect any of it, and every notification still calls into "dead" objects. Fix: have `subscribe` return an `AutoCloseable` handle, and tie closing it to a lifecycle (`try-with-resources`, `@PreDestroy`, `onDestroy`). A `WeakReference` is only a safety net: a lambda nobody else holds gets collected immediately, which easily becomes the opposite bug.
:::

**Ordering and threads.** The repo names one drawback correctly: notification order isn't guaranteed. With an `ArrayList` the order is registration order, but registration order depends on initialisation order, so nobody should rely on it. Two problems the repo doesn't mention: notification is **synchronous**, so a slow listener blocks the publisher (and whichever thread called `setOnline`), and neither the `ArrayList` nor the `online` field is thread-safe when another thread reports network changes.

## 4. A sturdier publisher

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

The same three scenarios again (self-unsubscribing listener, throwing listener, 1000 screens using `try-with-resources`):

```
hardened: going online
  listener failed: banner widget crashed
  sync sees online=true
hardened: listeners left = 2
hardened: listeners after 1000 screens = 2
```

One more detail in the repo deserves attention: `DataSyncManager` calls `networkManager.subscribe(this)` **inside its own constructor**. At that point the object isn't fully built; if the publisher notifies right away (or from another thread), the listener runs on a half-initialised object.

:::til[JDK 21 warns about constructors that leak this]{level=mid}
Since JDK 21, `javac -Xlint:this-escape` warns when the constructor of a public, extensible class may hand `this` to outside code before initialisation finishes, which is exactly `subscribe(this)` in a constructor. I tried it with a class that registers itself before assigning a field: javac reports `[this-escape] possible 'this' escape before subclass is fully initialized`. Fix: register from outside after construction (a `create()` factory method or the wiring code), or use `@PostConstruct` in Spring.
:::

## 5. Observer in Spring: events, transactions and message brokers

In Spring you rarely write a publisher yourself. `ApplicationEventPublisher` is the publisher, `@EventListener` is the subscriber, and the container handles registration. Here's publishing an event after a successful booking (Spring code, not run for this post):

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

Three things to know about Spring events:

- `@EventListener` runs **synchronously, on the same thread, inside the same transaction** as the publisher by default. If the listener throws, `book` gets that exception and the transaction rolls back. That may be what you want (a mandatory check) or not (a failed email losing the booking).
- `@Order` sets the order between listeners of the same event; without it, don't rely on any order.
- `@TransactionalEventListener(phase = AFTER_COMMIT)` runs only when the transaction commits, so no email goes out for a rolled-back booking. Add `@Async` if the request shouldn't wait for the listener.

:::tradeoff[A listener inside the transaction or after the commit]{level=senior}
- **`@EventListener` (inside the transaction)**: the listener sees uncommitted data and joins the same transaction, so it fits work that **must** succeed together with the business change (an audit row, a summary table in the same database). The price: a slow listener keeps locks held longer, and a failing listener rolls back the whole booking.
- **`@TransactionalEventListener(AFTER_COMMIT)`**: runs only once the data definitely exists, and listener failures don't affect the booking. The price: not durable (a crash at that moment loses the work), and writing to the database needs a new transaction.
Rule of thumb: work tied to data correctness goes inside the transaction; "telling the outside world" (email, cache, Kafka) goes after the commit, and through an outbox if it can't be lost.
:::

The repo's v2 booking flow publishes a Kafka event in the `postProcess` hook, i.e. **inside** the transaction. If the commit then fails, an event has already gone out for a booking that doesn't exist; move publishing after the commit and a crash right between commit and publish loses the event. That's the dual-write problem, and the standard answer is a transactional outbox: write the event to an `outbox` table in the same transaction and let another process read it and push it to the broker (see [Idempotency in distributed systems](/en/posts/idempotency-trong-he-thong-phan-tan) and [Message brokers and how to choose one](/en/posts/message-broker-va-cach-chon)).

:::pitfall[An AFTER_COMMIT listener isn't durable: a crash after commit loses its work]{level=senior}
`@TransactionalEventListener(phase = AFTER_COMMIT)` runs in memory after the database has committed. If the process dies, gets replaced by a deploy, or the listener throws at that moment, the listener's job (send an email, push to Kafka) is lost with no trace to retry from. Also, the original transaction is over, so writing to the database inside the listener needs a new one (`@Transactional(propagation = REQUIRES_NEW)`; since Spring 6.1 a plain `@Transactional` on such a listener is rejected at startup). Use AFTER_COMMIT for work you can afford to lose; use an outbox for work you can't.
:::

:::tradeoff[Hand-written Observer, Spring events, or a message broker]{level=senior}
- **Hand-written Observer**: inside a small object graph (UI, an SDK, a library), no framework needed. You own thread safety, error handling and listener lifecycles.
- **Spring `ApplicationEvent`**: decoupling modules inside one service (booking doesn't need to know about the email module). Synchronous by default and can be tied to the transaction, but lives in one JVM, isn't durable and doesn't retry.
- **A message broker (Kafka, RabbitMQ) + outbox**: when subscribers live in other services, or you need durability, retries, several independent consumers, or load buffering. The cost: infrastructure, latency, at-least-once delivery so consumers must be idempotent, harder debugging.
Rule of thumb: in-process events to decouple code, a broker to decouple systems. Don't use Kafka to let two classes in the same service talk to each other.
:::

In DDD these events have a name of their own, **domain events** (`BookingConfirmed`, `SeatsReleased`): the aggregate records them, the application service publishes them after saving, and other bounded contexts listen to update their own models; see [DDD and package structure](/en/posts/ddd-va-cau-truc-package).

## Exercises

### Exercise 1: Notify asynchronously but keep the order

Task: the `NetworkMonitor` in section 4 notifies synchronously, so a slow listener blocks the thread reporting network status. Change it so the publisher returns immediately, every listener still receives the changes **in the order they happened**, and shutting down delivers whatever is still queued.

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

Why: a multi-threaded pool would be faster but would lose ordering ("offline" could arrive before the "online" that happened before it). A single-thread executor is a FIFO queue. What a senior would also consider: `newSingleThreadExecutor`'s queue is unbounded, so a very slow listener makes it grow; for state like "online or not" only the latest value matters, so you can coalesce undelivered changes instead of delivering each one.

## Interview questions

### Junior

:::interview[What problem does the Observer pattern solve?]{level=junior}
One object (the publisher) has to tell several others when its state changes, without depending on each of them. The publisher keeps a list of subscribers behind an interface and calls each one; whoever cares subscribes. Adding a subscriber doesn't touch the publisher.
:::

### Mid

:::interview[When writing an Observer publisher, what do you watch out for?]{level=mid}
Iterate over a snapshot (`CopyOnWriteArrayList`) so self-unsubscribing listeners don't break anything; catch exceptions per listener so one bad listener doesn't block the rest; return an unsubscribe handle and tie it to a lifecycle to avoid leaks; notify only on change; don't rely on order; consider async delivery if listeners can be slow; never register `this` inside a constructor.
:::

:::interview[How do @EventListener and @TransactionalEventListener differ?]{level=mid}
`@EventListener` runs at publish time, synchronously, on the same thread and inside the same transaction; a listener exception fails the publishing method. `@TransactionalEventListener` defers to a transaction phase, `AFTER_COMMIT` by default, so it only runs if the commit succeeds; good for emails and cache eviction. It isn't durable: a crash after the commit loses the listener's work.
:::

:::interview[Why shouldn't you call subscribe(this) inside a constructor?]{level=mid}
At that point the object isn't fully built (a this-escape): if the publisher notifies immediately, or another thread does, the listener runs on an object whose fields may still be `null`, and a subclass (if any) hasn't run its constructor yet. Since JDK 21, `javac -Xlint:this-escape` warns about it. Register from outside once construction is done: a `create()` factory method, the wiring code, or `@PostConstruct`.
:::

### Senior

:::interview[For "after a booking succeeds, do X", when do you use a Spring event and when Kafka?]{level=senior}
A Spring event when X lives in the same service and can be lost or redone (cache eviction, metrics), and the goal is decoupling modules. Kafka (through an outbox) when X is in another service, must be durable, needs retries, several independent consumers or load buffering. Never publish to Kafka directly inside the database transaction: the dual write either emits events for rolled-back bookings or loses events on a crash after commit.
:::

:::interview[An Observer in your app is leaking memory. How do you investigate and fix it?]{level=senior}
Take a heap dump (`jcmd <pid> GC.heap_dump`), open it in Eclipse MAT, look at the dominator tree and the paths from GC roots to objects that should be dead; typically they're held by a singleton's listener list. Fix: `subscribe` returns an unsubscribe handle, closed as part of the lifecycle; add a metric for the listener count to catch it early. `WeakReference` is only a safety net because lambda listeners can get collected too soon.
:::

:::interview[A slow listener blocks the publisher. How do you notify asynchronously without losing order?]{level=senior}
Deliver events through a **single-thread** executor (a FIFO queue); the publisher just enqueues and returns. A multi-threaded pool is faster but reorders events. Watch out for: bounding the queue, or coalescing undelivered changes when only the latest value matters; catching listener exceptions inside the task; on shutdown, `shutdown` then `awaitTermination` so queued events are delivered. If you need ordering per key rather than globally, use one queue per key (like Kafka partitions).
:::

## Useful phrases for interviews

- "The publisher depends only on the listener interface, so adding a subscriber never touches it."
- "We iterate over a snapshot and isolate each listener's exceptions, so one bad listener can't starve the others."
- "Forgetting to unsubscribe is the lapsed listener problem; subscribe returns a handle that we close with the component's lifecycle."
- "In-process events decouple code; a broker with an outbox decouples systems."
- "An AFTER_COMMIT listener isn't durable, so anything we can't lose goes through the outbox."
- "A single-thread executor keeps the order of notifications without blocking the publisher."

---

*Notes based on the Advanced Backend course (Ronin Engineer), rewritten in my own words.*
