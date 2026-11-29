---
title: "When do you deliberately denormalize, and how do you keep redundant data correct?"
level: senior
access: pro
order: 230
subtopic: schema-patterns
tags: [denormalization, schema-design, performance]
posts: [database-phan-2, bai-tap-sql-e-learning, bai-tap-sql-join-group-by]
related: [database-normalization-1nf-2nf-3nf, join-fan-out-aggregation-wrong-sum, slow-query-investigation-sql]
---

## Short answer

**Only once you've measured** a hot read path that's slow because of joins or aggregation, and cheaper options (indexes, rewriting the query, a cache, a materialized view) aren't enough. Then add **deliberate redundant data** (counter columns, totals, summary tables) and **pick one sync mechanism explicitly**: same transaction, trigger, async event, or a reconciliation job.

## 1. What looks like denormalization but isn't?

`order_item.unit_price` looks like a copy of `product.price`, but it's **a different fact**: the price at the time of purchase. **A historical snapshot is correct normalization.**

## 2. A real example?

The % progress on a "My courses" page:

- Small data: computing completed / total lessons with `COUNT` for 50 courses per page load is fine.
- A progress table with hundreds of millions of rows: store `user_course.completed_lessons` and `course.total_lessons`.

```sql
-- in the same transaction as marking a lesson complete
UPDATE user_course SET completed_lessons = completed_lessons + 1
WHERE user_id = ? AND course_id = ?;   -- atomic, no read-modify-write in Java
```

## 3. Which sync mechanism?

| Mechanism | Pro | Con |
|---|---|---|
| Same transaction | Always right | Slower writes, hot rows |
| Trigger | Can't be forgotten | Hidden logic, hard to debug |
| Event/CDC | Doesn't block writes | Eventual consistency |
| Reconciliation job | Fixes drift | A window of wrong data |

## 4. Can redundant columns contradict each other?

Yes. `user_course_lesson` storing both `course_id` and `lesson_id` can record a lesson from **another course**. Block it with a composite FK:

```sql
ALTER TABLE lesson ADD UNIQUE (id, course_id);
ALTER TABLE user_course_lesson
  ADD FOREIGN KEY (lesson_id, course_id) REFERENCES lesson(id, course_id);
```

## Summary

- Measure first: `EXPLAIN ANALYZE`, p95, read/write ratio.
- Try indexes, query rewrites, caching, materialized views first.
- Historical snapshots aren't denormalization.
- Pick one sync mechanism and add reconciliation.
- Use composite FKs so redundant columns can't contradict.

## Follow-up questions

- **How do OLTP and reporting differ?** OLTP is normalized for fast, consistent writes; reporting uses a denormalized star schema (fact + dimension tables) in a warehouse/columnar store, loaded by ETL/CDC.
- **A senior signal?** A reconciliation job comparing redundant values against the source.
- **Trap:** "Normalization is always slow." Several joins on good indexes take a few ms; the bottleneck is usually a missing index.
