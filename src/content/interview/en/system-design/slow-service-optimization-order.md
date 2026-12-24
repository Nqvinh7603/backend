---
title: "A service is slow or overloaded every morning at 9 a.m. In what order do you optimise?"
level: mid
access: pro
order: 440
subtopic: scale-reliability
tags: [performance, problem-solving, caching]
posts: [nguyen-tac-scalability-performance-availability, giai-quyet-van-de-va-trade-off]
related: [p99-latency-vs-average, blameless-postmortem-action-items, overload-protection-traffic-spike]
quiz:
  question: "A service slows down every morning at 9, and your boss says to add Redis. What is the right first step?"
  options:
    - "Add Redis now, since a cache always makes reads faster"
    - "Measure p99, traces, slow queries to find the bottleneck"
    - "Double the instance count before peak hour"
    - "Rewrite the service in a faster language"
  answer: 1
  why: "Measure first, guess later: if the time goes to a query missing an index or to pool waits, Redis does nothing. A baseline is the only way to know which change actually helped."
  wrong:
    - "Without measuring you do not know if the time is in reads, writes, locks or a pool. A cache also adds stale data and invalidation."
    - "If the bottleneck is the DB or a dependency, more instances just push more connections into it."
    - "A rewrite is the costliest option, and backend services are usually slow on I/O such as the DB, rarely on the language."
---

## Short answer

**Measure first, guess later**: which endpoint is slow, where the time goes (DB, dependency, CPU, pool waits). Then **fix cheapest first**; "just add Redis" is only **one option**.

```mermaid
flowchart TD
  M["Measure: metrics, tracing,<br/>slow query log"] --> Q["Queries, indexes, N+1"]
  Q --> C["Cache"]
  C --> A["Async, load leveling"]
  A --> S["Scale: instances, replicas"]
  S --> V["Re-measure vs baseline"]
```


**3 points to say:**

1. Measure p99, traces, slow queries first.
2. Cheap first: queries, then cache, then scale.
3. Always keep a baseline and re-measure.

## 1. What is the order of optimization?

Like fixing a sluggish car: check tyre pressure and the air filter before replacing the engine.

1. **Measure**: p99 per endpoint, **traces** (a timeline of one request across services), slow query log.
2. **Code**: missing indexes, N+1, sequential calls that could be parallel.
3. **Cache** data that's read often and changes rarely.
4. **Async**: push non-urgent work onto a queue.
5. **Scale**: more instances, replicas.

## 2. Example: overload at 9 a.m.

Everyone logs in at once. Sometimes **no extra machines** are needed:

- **Precompute** dashboards at 8:50.
- **Move** a sync job that runs exactly at 9:00.

## 3. Answering "just add Redis"?

Ask **where it's slow** and the p99 target. If the bottleneck is a query missing an index, Redis just adds **one more system to run**.

## Follow-up questions

- **Fix what first?** The part taking the most time (Amdahl's law).
- **No numbers?** Then you can't tell what you fixed.
- **Trap:** "Slow means add servers." If the DB is the bottleneck, more app servers make it worse.
