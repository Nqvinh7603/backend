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

Spring keeps the transaction in a **ThreadLocal** of the calling thread. `parallelStream()` runs on **common-pool** threads, so they are **outside the transaction**.

| What you need | Calling thread | `parallelStream` thread |
| --- | --- | --- |
| Transaction | yes | no |
| Persistence context, lazy load | yes | unsafe: the `Session` is not thread-safe |
| `SecurityContext`, MDC | yes | no |

**3 points to say:**

1. A transaction is bound to one thread.
2. Other threads write separately, no shared rollback.
3. For speed: one query, batching, or deliberate small chunks.

## 1. What goes wrong in real runs?

Like handing work to people outside your company: they can do it, but they did not sign your contract, and cancelling the contract does not undo their part.

- One element fails halfway: work already written on other threads **does not roll back**.
- Touching a lazy relation in the lambda: several threads share one `Session`, so it fails randomly; an entity loaded on that thread gives `LazyInitializationException`.
- The common pool is shared by the whole JVM: one heavy job slows every other `parallelStream`.

## 2. How do you rewrite it?

Slowness usually comes from **N+1** or row-by-row writes, not from too few threads:

```java
@Transactional
public void reprice(List<Long> ids) {
    List<Order> orders = repo.findAllById(ids);   // 1 query instead of N
    orders.forEach(Order::reprice);               // dirty checking, flushed in batches
}
// spring.jpa.properties.hibernate.jdbc.batch_size=50
```

If you truly need parallelism: split the list into chunks, one transaction per chunk on a bounded executor, and accept re-running a failed chunk.

## Follow-up questions

- **Does `@Async` have the same problem?** Yes, see [@Async pitfalls](https://steelreed.com/en/interview/concurrency/spring-async-pitfalls/).
- **What about virtual threads?** Still a different thread; the transaction does not follow.
- **Trap:** "More threads means faster." Extra threads are still capped by the database connection pool, often just 10.
