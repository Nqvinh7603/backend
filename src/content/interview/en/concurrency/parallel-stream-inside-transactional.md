---
title: "AI “sped up” a job with `parallelStream()` inside a `@Transactional` method. What is wrong with it?"
level: mid
access: pro
order: 440
subtopic: async-virtual-threads
tier: extended
tags: [parallel-stream, transactional, threadlocal, spring, ai-generated-code]
posts: [ba-cau-tu-hoi-khi-review-code-ai, completablefuture-va-lap-trinh-bat-dong-bo]
related: [spring-async-pitfalls, threadlocal-leak-context-propagation, parallel-stream-and-stream-performance]
quiz:
  question: "Inside a `@Transactional` method: `orders.parallelStream().forEach(o -> repo.save(update(o)))`. One element throws halfway. What happens?"
  options:
    - "Everything rolls back, because the whole stream is in one transaction"
    - "Work done on common-pool threads is not in that transaction; it may be written and not roll back"
    - "Spring opens one transaction per thread and rolls them all back"
    - "`parallelStream` runs sequentially when `@Transactional` is present"
  answer: 1
  why: "Spring binds the transaction to the current thread via ThreadLocal. ForkJoinPool.commonPool threads do not see it, so each save runs on its own (or fails) and nothing rolls back together; lazy loading breaks too."
  wrong:
    - "The transaction is bound to the calling thread only. Work on that thread rolls back, but saves on other threads committed separately."
    - "Spring neither opens nor links transactions for other threads. Each `save` there commits by itself and nothing rolls it back."
    - "The Stream API knows nothing about Spring annotations, so it still splits the work across the common pool."
---

## Short answer

Spring keeps the transaction in a `ThreadLocal` of the calling thread. `parallelStream()` hands work to common-pool threads, and those threads are outside the transaction.

| What you need | Calling thread | `parallelStream` thread |
| --- | --- | --- |
| Transaction | yes | no |
| Persistence context, lazy load | yes | unsafe: the `Session` is not thread-safe |
| `SecurityContext`, MDC | yes | no |

**3 points to say:**

1. A transaction is bound to one thread.
2. Other threads write separately, with no shared rollback.
3. For speed, combine queries and write in batches.

## 1. One order fails, and `save` calls on other threads don't roll back

A job reprices 1,000 orders, and `parallelStream()` splits them between the calling thread and the common pool. Halfway through, one order throws. The work done on the calling thread rolls back, but each `save` on another thread has already committed in its own transaction. The table now holds a mix of old and new prices.

Reading a lazy relation in the lambda breaks too. Several threads sharing one `Session` fail at random, and an entity loaded on a worker thread throws `LazyInitializationException`. The common pool also serves the whole JVM, so this job slows every other `parallelStream`.

## 2. Combine queries and write in batches on one thread

Jobs like this are usually slow because of N+1 or row-by-row writes. Fix that and one thread is enough:

```java
@Transactional
public void reprice(List<Long> ids) {
    List<Order> orders = repo.findAllById(ids);   // 1 query instead of N
    orders.forEach(Order::reprice);               // dirty checking, flushed in batches
}
// spring.jpa.properties.hibernate.jdbc.batch_size=50
```

With a batch size of 50, 1,000 `UPDATE`s go out in 20 trips.

If there is so much data that you still need parallelism, split the list into chunks. Run each chunk in its own transaction on a bounded executor, and re-run any chunk that fails.

## Follow-up questions

- **Does `@Async` have the same problem?** Yes, see [@Async pitfalls](https://steelreed.com/en/interview/concurrency/spring-async-pitfalls/).
- **What about virtual threads?** Still a different thread; the transaction does not follow.
- **Trap:** Adding threads for speed while forgetting the connection pool, often just 10 connections. The extra threads only wait, and other requests run out of connections too.
