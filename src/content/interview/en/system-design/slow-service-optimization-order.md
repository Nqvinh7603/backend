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
---

## Short answer

**Measure first, guess later**: which endpoint is slow and where the time goes (DB, dependency, CPU, waiting for a pool). Then **fix from cheap to expensive**; "just add Redis" is **one option**, and you measure the bottleneck before agreeing.

```mermaid
flowchart TD
  M["Measure: metrics, tracing,<br/>slow query log"] --> Q["Queries, indexes, N+1"]
  Q --> C["Cache"]
  C --> A["Async, load leveling"]
  A --> S["Scale: instances, replicas"]
  S --> V["Re-measure vs baseline"]
```

**3 points to say:**

1. **Measure first**: p50/p99 per endpoint, traces, slow query log, pool usage; by **Amdahl's law**, fix what takes the most time.
2. **Cheap before expensive**: query/index → cache → async → scale; sometimes **rescheduling or precomputing** is enough, no new machines.
3. When the boss says "add Redis": **ask for the goal**, measure the bottleneck, always keep a **baseline** and re-measure after the change.

## 1. What's the order?

1. **Measure**: p50/p99 per endpoint, traces breaking down time, slow query log, thread/connection pool usage, GC.
2. **Code and data access**: missing indexes, N+1, `SELECT *`, sequential calls that could be parallel, oversized payloads.
3. **Cache**: read-heavy, rarely-changing data; settle TTL, invalidation, target hit rate.
4. **Async / smoothing**: move work that needn't be synchronous (email, reports) to a queue; shift heavy jobs out of peak hours.
5. **Scale**: more instances, read replicas; architecture changes last.

Per **Amdahl's law**: fix the part that takes the most time first.

## 2. Example: overload at 9 a.m.

Every employee logs in and opens the dashboard at once. You may **not need more capacity**:

- **Precompute** dashboards at 8:50, cached per department.
- **Spread out** the sync job that runs at exactly 9:00.
- **Change perception**: show the frame first, load the numbers after.

**Measure again** after each step to know it worked.

## 3. How do you answer "just add Redis"?

- Ask: **where is it slow**, what's the p99 target, can the data tolerate being **stale**?
- If the bottleneck is one query missing an index, Redis just adds **another system to run** and an invalidation problem.

## Follow-up questions

- **What if cached data goes wrong?** TTL, cache-aside, deleting the key on write.
- **What if there are no numbers?** You can't tell what you fixed; always record a baseline before changing things.
- **Trap:** "Slow means add servers." If the bottleneck is the DB or a lock, more app servers make it worse.

::::deep[Amdahl's law in performance work]
If a part takes fraction p of total time and you make it s times faster, the whole speeds up by only 1 / ((1 − p) + p/s). Example: a query is 80% of request time; making it 10× faster makes the request ~3.6× faster. Optimising serialisation at 5% of the time gains at most ~5% even if it became infinitely fast. That's why a time-breakdown trace has to come before any decision.
::::
