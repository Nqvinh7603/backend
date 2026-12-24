---
status: hidden
title: "When do you deliberately denormalize, and how do you keep redundant data correct?"
level: senior
access: pro
order: 230
subtopic: schema-patterns
tags: [denormalization, schema-design, performance]
posts: [database-phan-2, bai-tap-sql-e-learning, bai-tap-sql-join-group-by]
related: [database-normalization-1nf-2nf-3nf, join-fan-out-aggregation-wrong-sum, slow-query-investigation-sql]
quiz:
  question: "The order list page seems slow, and the team wants to add `customer_name` to `orders` to drop a JOIN. What is the right first step?"
  options:
    - "Add the column now, since denormalizing is always faster than a JOIN"
    - "Add the column and let the app update it whenever, no reconciliation"
    - "Drop the foreign key between the tables so the JOIN runs faster"
    - "Measure with `EXPLAIN ANALYZE` and p95, try indexes, query fixes, cache first"
  answer: 3
  why: "Denormalize only once you have measured that the JOIN is the culprit and cheaper fixes fall short. Redundant data without a sync mechanism and reconciliation will drift sooner or later."
  wrong:
    - "An indexed JOIN is usually fast enough, and without measuring you do not know whether the JOIN or something else is slow."
    - "Redundant data with no sync mechanism and no reconciliation means `customer_name` will drift from the source table sooner or later."
    - "A foreign key does not slow a JOIN; indexes decide JOIN speed. Dropping the FK only removes integrity protection."
---

## Short answer

**Only once you've measured** that a hot read path is slow because of JOINs or aggregation, and cheaper fixes aren't enough. Then add **deliberate redundant data** and **pick one clear sync mechanism**.

```mermaid
flowchart TD
  M["Measure: EXPLAIN ANALYZE, p95"] --> C["Try index, query rewrite,<br/>cache, materialized view"]
  C -->|"still slow"| D["Add redundant column/table"]
  D --> S["Pick one sync mechanism"]
  S --> R["Reconciliation job"]
```

**3 points to say:**

1. Measure first, try cheap fixes first.
2. One sync mechanism only.
3. A reconciliation job.

## 1. What do you measure before denormalizing?

Like writing the balance on the cover of a savings book: quick to read, but every deposit or withdrawal must update the cover too, and forgetting makes it wrong.

- `EXPLAIN ANALYZE` and the p95 latency of the slow page.
- Try indexes, query rewrites, caching, materialized views first.
- Note: `order_item.unit_price` (price at purchase) is **historical fact**, not denormalization.

## 2. A real example?

Progress % on a "My courses" page: with a progress table of hundreds of millions of rows, store `user_course.completed_lessons` ahead of time.

```sql
-- in the same transaction as marking the lesson complete
UPDATE user_course SET completed_lessons = completed_lessons + 1
WHERE user_id = ? AND course_id = ?;
```

## 3. Which sync mechanism?

| Mechanism | Pro | Con |
|---|---|---|
| same transaction | always right | slower writes, hot rows |
| trigger | can't be forgotten | hidden logic, hard to debug |
| event/CDC | doesn't block writes | a few seconds' lag |

Plus a **reconciliation job** that compares redundant values with the source and fixes gaps.

## Follow-up questions

- **What about reporting?** An analytics store uses a denormalized model (fact + dimension tables) loaded via ETL/CDC; OLTP stays normalized.
- **Can redundant columns contradict each other?** Yes; use a composite foreign key, e.g. `(lesson_id, course_id)`, to block it.
- **Trap:** "Normalization is always slow." Many JOINs on good indexes still take a few ms; the bottleneck is usually a missing index.
