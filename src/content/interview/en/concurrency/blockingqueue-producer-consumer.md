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

`BlockingQueue` packages the locking and waiting: **`put` waits when full**, **`take` waits when empty**. A **bounded** queue gives **backpressure** instead of filling the heap.

```mermaid
flowchart TD
  P["Producer: put()"] --> Q["ArrayBlockingQueue(1000)"]
  Q --> C1["Consumer 1: take()"]
  Q --> C2["Consumer 2: take()"]
  Q -.->|"full: put() waits"| P
```

**3 points to say:**

1. No hand-written `wait`/`notify`.
2. Always set a bound: unbounded is a slow OOM.
3. Stop with a poison pill or `interrupt`.

## 1. Minimal code?

Like a sushi conveyor with a fixed number of plates: when it's full the chef waits, when it's empty the customers wait.

```java
BlockingQueue<Order> queue = new ArrayBlockingQueue<>(1000);
queue.put(order);                       // producer: waits when full
while (true) {                          // consumer
    Order o = queue.take();             // waits when empty
    if (o == POISON) break;             // stop signal
    process(o);
}
```

## 2. What does each method do when full?

| Method | When full |
|---|---|
| `put` | waits until there is room |
| `offer(x, 100, MILLISECONDS)` | waits a while, then returns `false` |
| `offer(x)` | returns `false` at once |
| `add` | throws `IllegalStateException` |

## 3. Which queue to pick?

- **`ArrayBlockingQueue`**: fixed array, one lock; always bounded.
- **`LinkedBlockingQueue`**: two locks, so put and take run in parallel; remember to pass a capacity.
- **`SynchronousQueue`**: holds nothing, hands each item straight from producer to consumer.

## Follow-up questions

- **Several consumers: how many poison pills?** One per consumer; or use an [ExecutorService](https://steelreed.com/en/interview/concurrency/executorservice-thread-pool-basics/), which is a producer-consumer too.
- **When Kafka instead of a `BlockingQueue`?** When work crosses processes or must survive a restart; a `BlockingQueue` is lost when the JVM stops.
- **Trap:** "`new LinkedBlockingQueue<>()` is enough." Without a capacity the bound is `Integer.MAX_VALUE`: a fast producer fills the heap.
