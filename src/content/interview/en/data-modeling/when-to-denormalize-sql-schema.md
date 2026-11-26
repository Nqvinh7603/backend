---
title: "When do you deliberately denormalize, and how do you keep redundant data correct?"
level: senior
access: pro
order: 80
tags: [denormalization, schema-design, performance]
posts: [database-phan-2, bai-tap-sql-e-learning, bai-tap-sql-join-group-by]
related: [database-normalization-1nf-2nf-3nf, join-fan-out-aggregation-wrong-sum, slow-query-investigation-sql]
---

## Short answer

Only when I have measured a hot read path that is slow because of joins or aggregation, and cheaper fixes (indexes, rewriting the query, caching) are not enough. Then I add deliberate redundancy (counter columns, totals, summary tables) and pick an explicit sync mechanism: same transaction, trigger, async event, or a periodic reconciliation job.

## Deep dive

**Not denormalization:** `order_item.unit_price` looks like a copy of `product.price`, but it is a *different fact* — the price at purchase time. A historical snapshot is perfectly normalized.

**Real example — progress % on a "my courses" page:** computing completed/total lessons with `COUNT` for 50 courses on every page view is fine at small scale. Once the progress table reaches hundreds of millions of rows, store `user_course.completed_lessons` and `course.total_lessons`, updated in the same transaction that marks a lesson done, via `UPDATE ... SET completed_lessons = completed_lessons + 1` (atomic, no read-modify-write in Java).

| Sync mechanism | Pros | Cons |
|---|---|---|
| Same transaction | Always correct | Higher write latency, row hotspots |
| Trigger | Can't be forgotten | Hidden logic, hard to debug |
| Event/CDC | Doesn't block writes | Eventual consistency |
| Reconciliation job | Fixes drift | Window of wrong data |

**Dangerous redundant columns:** `user_course_lesson` storing both `course_id` and `lesson_id` can contradict itself (lesson belongs to another course). Prevent it with a composite FK `(lesson_id, course_id) REFERENCES lesson(id, course_id)` backed by `UNIQUE(id, course_id)` on `lesson`.

**OLTP vs OLAP:** OLTP stays normalized for fast, consistent writes; reporting uses a denormalized star schema (fact + dimension tables) in a warehouse or columnar store, loaded via ETL/CDC.

## Tips & follow-ups

- Always say "measure first": EXPLAIN ANALYZE, p95 latency, read/write ratio.
- Consider a materialized view before hand-syncing columns.
- A reconciliation job that re-checks redundant values against the source is a senior signal.
- **Common misconception:** "normalized means slow" — several joins on good indexes still take a few ms; the bottleneck is usually a missing index, not normalization.
