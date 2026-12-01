---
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
---

## Short answer

**Only after measuring** a hot read path that is slow because of joins/aggregation, when cheaper fixes aren't enough. Then add **deliberate redundant data** and **pick one clear sync mechanism**.

```mermaid
flowchart TD
  M["Measure: EXPLAIN ANALYZE, p95"] --> C["Try index, query rewrite,<br/>cache, materialized view"]
  C -->|"still slow"| D["Add redundant column/table"]
  D --> S["Pick one sync mechanism"]
  S --> R["Reconciliation job"]
```

**3 points to say:**

1. **Measure first** (`EXPLAIN ANALYZE`, p95, read/write ratio); try indexes, queries, cache, materialized views first.
2. A **historical snapshot** (price at booking) is not denormalization.
3. Pick **one sync mechanism** (same transaction, trigger, event/CDC) + a **reconciliation job**; a **composite FK** keeps redundant columns from contradicting.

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

## Follow-up questions

- **How do OLTP and reporting differ?** OLTP is normalized for fast, consistent writes; reporting uses a denormalized star schema (fact + dimension tables) in a warehouse/columnar store, loaded by ETL/CDC.
- **A senior signal?** A reconciliation job comparing redundant values against the source.
- **Trap:** "Normalization is always slow." Several joins on good indexes take a few ms; the bottleneck is usually a missing index.
