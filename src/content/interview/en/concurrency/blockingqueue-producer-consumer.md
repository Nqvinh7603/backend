---
title: "How do you write a producer-consumer in Java? Why use a bounded `BlockingQueue` instead of your own `wait`/`notify`?"
level: mid
access: pro
order: 320
subtopic: thread-pools
tier: extended
tags: [blockingqueue, producer-consumer, backpressure]
posts: [executorservice-va-virtual-thread]
related: [executorservice-thread-pool-basics, synchronized-how-it-works, thread-safe-collections-java, interruptedexception-handling]
quiz:
  question: "A producer reads a file 10 times faster than the consumer writes to the DB, using `new LinkedBlockingQueue<>()`. What happens after a few hours?"
  options:
    - "The producer slows down on its own once the queue holds 1000 items"
    - "The queue throws an exception as soon as the consumer falls behind"
    - "The consumer starts extra threads to catch up with the producer"
    - "The queue keeps growing until the heap runs out: OutOfMemoryError"
  answer: 3
  why: "Without a capacity, `LinkedBlockingQueue` is bounded at `Integer.MAX_VALUE`, so `put` almost never waits. Pass a capacity so `put` blocks the producer (backpressure)."
  wrong:
    - "There is no 1000 threshold. Without a capacity, `put` almost never blocks the producer."
    - "The queue knows nothing about consumer speed; `put` just adds. Even on a full bounded queue, `put` waits instead of throwing."
    - "A queue creates no threads. You have exactly as many consumers as you started."
---

## Short answer

`BlockingQueue` handles the locking and waiting for you: `put` waits when the queue is full, `take` waits when it is empty. With a bound, a producer that is too fast gets held back (backpressure) and the heap doesn't fill up.

```mermaid
flowchart TD
  P["Producer: put()"] --> Q["ArrayBlockingQueue(1000)"]
  Q --> C1["Consumer 1: take()"]
  Q --> C2["Consumer 2: take()"]
  Q -.->|"full: put() waits"| P
```

**3 points to say:**

1. No hand-written `wait`/`notify`.
2. Always set a capacity, or risk an OOM.
3. Stop with a poison pill or `interrupt`.

## 1. `put` blocks the producer once 1,000 orders are queued

The producer reads orders from a file and `put`s them in the queue; the consumer `take`s them out and writes to the DB. If the consumer is slower, the queue gradually reaches 1,000 orders and the next `put` waits until a slot opens.

```java
BlockingQueue<Order> queue = new ArrayBlockingQueue<>(1000);
queue.put(order);                       // producer: waits when full
while (true) {                          // consumer
    Order o = queue.take();             // waits when empty
    if (o == POISON) break;             // stop signal
    process(o);
}
```

With `wait`/`notify` you have to hold the right lock, recheck the condition in a `while` loop and wake the right thread. Get one step wrong and a thread waits forever, a bug that is very hard to reproduce.

## 2. Full queue: `put`, `offer` and `add` behave differently

| Method | When full |
|---|---|
| `put` | waits until there is room |
| `offer(x, 100, MILLISECONDS)` | waits a while, then returns `false` |
| `offer(x)` | returns `false` at once |
| `add` | throws `IllegalStateException` |

A background job can use `put`. Inside an HTTP request, prefer `offer` with a time limit, so the user gets an early error instead of an endless wait.

## 3. Start with `ArrayBlockingQueue`

Its constructor requires a capacity, so you can't forget one. When many threads fight over its single lock, try `LinkedBlockingQueue`: `put` and `take` use separate locks and can run in parallel, but you must remember to pass a capacity. `SynchronousQueue` holds nothing; `put` waits until a consumer takes the item directly.

## Follow-up questions

- **Several consumers: how many poison pills?** One per consumer. Or use an [ExecutorService](https://steelreed.com/en/interview/concurrency/executorservice-thread-pool-basics/), which is a producer-consumer inside.
- **When would you use Kafka instead of a `BlockingQueue`?** When work crosses processes or must survive a restart; a `BlockingQueue` is lost when the JVM stops.
- **Trap:** `new LinkedBlockingQueue<>()` with no capacity is bounded at `Integer.MAX_VALUE`. `put` almost never waits, so a fast producer fills the heap.
