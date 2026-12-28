---
title: "AI sped up a Kafka consumer by handing each record to a thread pool. Lag dropped, but after a restart orders went missing. Why?"
level: mid
access: pro
order: 420
subtopic: consumer
tier: extended
tags: [kafka, consumer, offset-commit, thread-pool, ai-generated-code]
posts: [ba-cau-tu-hoi-khi-review-code-ai, kafka-consumer-group-rebalance-va-liveness]
related: [kafka-offset-commit-strategies, idempotent-kafka-consumer, kafka-consumer-lag-scaling]
quiz:
  question: "The listener only calls `executor.submit(() -> process(record))` and returns; offsets are committed after each poll. The pod is killed with 200 tasks queued. After restart?"
  options:
    - "Kafka redelivers those 200 records because they were not finished"
    - "The thread pool saved the queued work to disk and resumes it"
    - "Kafka detects unfinished records through heartbeats"
    - "The 200 records are lost: offsets were committed when the listener returned, though the work was still queued"
  answer: 3
  why: "To Kafka, “processed” means the listener returned. It returned right after `submit`, the offset was committed, and the real work sat in the pool's memory and died with the pod; Kafka will not resend it."
  wrong:
    - "Kafka only looks at committed offsets. Those 200 records' offsets were committed, so Kafka treats them as done."
    - "An `ExecutorService` queue lives in memory. When the pod is killed it is gone."
    - "Heartbeats only say the consumer is alive; they carry nothing about which records were finished."
---

## Short answer

A record counts as done when the listener returns. Hand it to a thread pool and return at once, and the offset is committed before the work runs; if the pod dies, whatever is left in the pool is gone.

```mermaid
flowchart TD
  P["poll() gets 500 records"] --> S["Listener: submit to pool, return at once"]
  S --> C["Commit offset 500"]
  C --> K["Pod is killed"]
  K --> L["200 queued tasks lost, Kafka will not resend"]
```

**3 points to say:**

1. Commit after processing.
2. For speed: more partitions, higher `concurrency`.
3. The consumer must be idempotent.

## 1. Offsets are committed while records still sit in the pool

`executor.submit()` only puts the task on an in-memory queue and returns. The listener therefore races through 500 records, Spring Kafka commits the offset, and lag on the chart falls to almost 0.

Say the pool has finished 300 orders when the pod is killed. The other 200 disappear with its memory. After the restart the consumer reads from the committed offset, so Kafka doesn't send those orders again.

## 2. Raise `concurrency` to process partitions in parallel

For a topic with 6 partitions, set `concurrency = 6`. Each thread owns one partition, order per key is kept, and the listener returns only once the order has been handled:

```java
@KafkaListener(topics = "orders", concurrency = "6")
public void on(OrderEvent e) {
    orderService.handle(e);   // returns when done; commit with AckMode.RECORD/BATCH
}
```

If that is still too slow, take records in batches and write to the DB once before committing. Your own pool is harder: with records 10 and 12 done and 11 still running, you may only commit through record 10. Confluent Parallel Consumer already takes care of this.

## 3. Checking consumer code written by AI

Search listeners for `submit`, `CompletableFuture.runAsync` and `@Async`, then work out when the offset is committed. `enable.auto.commit=true` combined with async processing loses messages too. To verify, kill the pod while it is processing and count the orders again.

## Follow-up questions

- **How do you choose a commit strategy?** See [Offset commit strategies](https://steelreed.com/en/interview/messaging-kafka/kafka-offset-commit-strategies/).
- **What if slow processing gets the consumer removed from the group?** Lower `max.poll.records` or move heavy work to a durable queue.
- **Trap:** Falling lag doesn't prove the consumer got faster. Lag is based on committed offsets, so committing early lowers it too.
