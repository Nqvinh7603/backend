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

Kafka treats a record as **done when the listener returns**. Hand it to a pool and return, and the offset is **committed before the work runs**; if the pod dies, queued work is **gone**.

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

## 1. Speeding up the right way

Like a warehouse clerk signing "received" while the goods still sit outside the door: if they vanish, the paper still says received.

- **Parallel by partition**: `concurrency = 6` for a 6-partition topic, one thread per partition, order per key kept.
- **Process in batches**: take a batch, write to the DB once, then commit.
- If you really need your own pool: commit only up to the last **contiguous finished** record (libraries like Confluent Parallel Consumer do this).

```java
@KafkaListener(topics = "orders", concurrency = "6")
public void on(OrderEvent e) {
    orderService.handle(e);   // returns when done; commit with AckMode.RECORD/BATCH
}
```

## 2. Reviewing an AI-written consumer

- `submit`, `CompletableFuture.runAsync` or `@Async` inside a listener: ask when the offset is committed.
- `enable.auto.commit=true` plus async processing: message loss is nearly certain.
- Test it: kill the pod mid-processing and count the orders again.

## Follow-up questions

- **Choosing a commit strategy?** See [Offset commit strategies](https://steelreed.com/en/interview/messaging-kafka/kafka-offset-commit-strategies/).
- **Slow processing gets the consumer kicked from the group?** Lower `max.poll.records` or move heavy work to a separate durable queue.
- **Trap:** "Lag dropped, so it is faster." Lag dropped because offsets were committed early, not because the work was done.
