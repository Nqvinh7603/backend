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
  why: "Measure first, because if the time goes to a query missing an index or to pool waits, Redis does nothing. A baseline is the only way to know which change actually helped."
  wrong:
    - "Without measuring you do not know if the time is in reads, writes, locks or a pool. A cache also adds stale data and invalidation."
    - "If the bottleneck is the DB or a dependency, more instances just push more connections into it."
    - "A rewrite is the costliest option, and backend services are usually slow on I/O such as the DB, rarely on the language."
---

## Short answer

Measure first to learn which endpoint is slow and where the time goes: the DB, another service, CPU or waiting for a pool. Then fix things from cheapest to most expensive.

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

## 1. Reading a trace to find the bottleneck

Pull a trace (the timeline of one request across services) from 9:05. Say the request took 2 seconds and 1.6 of them were a single SQL query. However fast you make the rest, you save at most 0.4 seconds, so the query comes first.

Before changing anything, record p99 per endpoint and the slow query log. That is the baseline you compare against later.

## 2. Fix queries first, add instances last

1. Queries and code: add indexes, remove N+1, run independent calls in parallel.
2. Cache data that is read often and rarely changes.
3. Push work that can wait onto a queue.
4. Add instances or read replicas.

Measure again after each step and stop once p99 meets the target.

## 3. Precompute dashboards and move jobs away from 9 a.m.

Overload at one fixed hour usually means several things pile up together. Everyone logs in and opens a dashboard just as a sync job starts at 9:00. Precompute the dashboards from 8:50 and move the job to a quiet hour, and you may not need more machines.

## Follow-up questions

- **How do you answer a boss who says "add Redis"?** Ask where it is slow and what p99 is needed. If a query is missing an index, Redis is only one more system to run.
- **Which part do you fix first?** The one taking the most time, per Amdahl's law.
- **Trap:** Adding app servers while the DB is the bottleneck makes everything slower, because each new instance opens more connections to that same DB.
