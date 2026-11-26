---
title: "A service is slow or overloaded every morning at 9 a.m. In what order do you optimise?"
level: mid
access: pro
order: 100
tags: [performance, problem-solving, caching]
posts: [nguyen-tac-scalability-performance-availability, giai-quyet-van-de-va-trade-off]
related: [p99-latency-vs-average, problem-definition-5-whys-root-cause, overload-protection-traffic-spike]
---

## Short answer

Measure before guessing: find which endpoint is slow and where the time goes (DB, dependency, CPU, waiting on a pool) using metrics and tracing. Then fix from cheap to expensive: queries/indexes and N+1 → caching → async processing or shaping demand → scaling. When your manager says "just add Redis", treat it as one option, ask for the goal and measure the bottleneck before agreeing.

## Deep dive

A suggested order:

1. **Measure**: p50/p99 per endpoint, traces breaking down time, slow query log, thread/connection pool usage, GC.
2. **Fix code and data access**: missing indexes, N+1, `SELECT *`, sequential calls that could run in parallel, oversized payloads.
3. **Cache**: read-heavy, rarely changing data; define TTL, invalidation and a target hit rate.
4. **Async / shape demand**: push work that needn't be synchronous (emails, reports) to a queue; move heavy jobs out of peak hours.
5. **Scale**: add instances, read replicas; change the architecture last.

The 9 a.m. overload: every employee logs in and opens the dashboard at once. You may not need more capacity: precompute the dashboard at 8:50, cache it per department, stagger the sync job that also runs at 9:00, or change perception (render the shell first, load numbers after). Re-measure after each step.

For "add Redis": ask where it's slow, what the p99 target is, and whether the data tolerates staleness. If the bottleneck is a query missing an index, Redis just adds a system to operate and an invalidation problem.

## Tips & follow-ups

- Senior signal: optimise by Amdahl's law, fixing the largest share of time first.
- Follow-up: "After caching, what if data is wrong?" Talk about TTL, cache-aside and deleting keys on write.
- Always have a baseline and measure after changes; without numbers you don't know what you fixed.
- **Common misconception:** slow means add servers. If the bottleneck is the database or a lock, more app servers make it worse.
