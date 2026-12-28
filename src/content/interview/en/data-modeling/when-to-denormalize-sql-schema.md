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

When you have measured that a busy read is slow because of JOINs or aggregation, and cheaper fixes fall short. Then store the redundant copy and pick one clear way to keep it correct.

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

## 1. Measure the query before denormalizing

Each course on the "My courses" page needs a progress bar, so the query joins the progress table and runs a `COUNT` of finished lessons. With hundreds of millions of rows in there the page may get slow, but don't add a column yet. Run `EXPLAIN ANALYZE`, check the page's p95, then try an index, a query rewrite, a cache or a materialized view.

If it is still slow, store the count in `user_course.completed_lessons`.

## 2. Updating the count in the same transaction

```sql
-- in the same transaction as marking the lesson complete
UPDATE user_course SET completed_lessons = completed_lessons + 1
WHERE user_id = ? AND course_id = ?;
```

Both changes share a transaction, so they commit or roll back together. Add one only if the lesson's state really changed. If a learner clicks "complete" twice and both clicks count, the number is already wrong.

## 3. Comparing transactions, triggers, events and reconciliation jobs

Start with the same transaction, because reads are always right. In exchange, writes are slower, and people updating the same row wait for each other. When that becomes too slow, move to events or CDC and accept a number that lags by a few seconds. A trigger can't be forgotten, but its logic is tucked away in the DB and hard to debug.

Whichever you choose, run a scheduled job that recounts from the source table and repairs the differences.

## Follow-up questions

- **Is `order_item.unit_price` denormalization?** No. It is the price at purchase, a historical fact, so it must not follow later price changes.
- **Can redundant columns contradict each other?** Yes. A composite foreign key such as `(lesson_id, course_id)` blocks it.
- **Trap:** Blaming the JOIN before measuring. A well-indexed JOIN usually takes a few ms, so the page stays slow after you remove it and you own one more column to keep correct.
