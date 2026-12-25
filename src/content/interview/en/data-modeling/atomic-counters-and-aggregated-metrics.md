---
title: "How do you update counters and click statistics correctly and fast?"
level: mid
access: pro
order: 410
subtopic: domain-cases
tier: extended
tags: [counter, lost-update, aggregation, hyperloglog]
posts: [data-modeling-case-study-da-ngon-ngu-sap-xep-lich, quy-trinh-data-modeling-va-table-template]
related: [sql-view-vs-materialized-view, btree-lsm-columnar-storage-engines]
quiz:
  question: "Two requests both read `views = 100`, each computes `views + 1` in Java and calls `save()`. What is the final value?"
  options:
    - "`views = 102`, because each request added exactly one view"
    - "One request hits a deadlock and Spring retries it, giving 102"
    - "`views = 101`: one increment is lost (lost update); use `SET views = views + 1`"
    - "`views = 102`, because the default transaction locked the row on read"
  answer: 2
  why: "Read-modify-write in Java lets the two requests overwrite each other. The default transaction does not lock rows on `SELECT`, so update atomically in the DB or use `@Version`."
  wrong:
    - "Both compute from 100, so both write 101; the later write overwrites the earlier one."
    - "There is no deadlock: a plain `SELECT` locks no row and the two `UPDATE`s run in turn. Spring does not retry by itself either."
    - "A default transaction takes no row lock on read; for that you must write `SELECT ... FOR UPDATE`."
---

## Short answer

**Don't read-modify-write in Java** (you lose counts to **lost updates**): update **atomically** with `SET cnt = cnt + 1`. Dashboards read **pre-aggregated tables**; counting distinct users uses **HyperLogLog**.

```mermaid
flowchart TD
  E["Click event"] --> C["UPDATE cnt = cnt + 1"]
  C -->|"row too hot"| S["Split slots / Redis<br/>then flush"]
  E --> R["Rollup per minute/hour"]
  R --> D["Dashboard"]
  E -->|"count distinct users"| H["HyperLogLog"]
```

**3 points to say:**

1. Increment atomically inside the DB.
2. A too-hot row: split into slots or use Redis.
3. Dashboards read rollup tables.

## 1. How does a lost update happen?

Like two people reading 100 on a scoreboard, each adding 1 and writing "101": one count is lost.

```java
Post p = repo.findById(id).orElseThrow();   // WRONG: two requests both read 100
p.setViews(p.getViews() + 1);               // both write 101

@Modifying @Query("update Post p set p.views = p.views + 1 where p.id = :id")
int incrementViews(long id);                // RIGHT: the DB adds, nothing lost
```

## 2. What if the counter is too hot?

A viral post turns **one row into a lock hotspot**.
- **Split slots**: N rows `(post_id, slot)`, add to a random slot, `SUM` on read.
- **Count in Redis** (`INCR`) and flush to the DB periodically.

## 3. Why do dashboards need rollup tables?

`COUNT(*)` over millions of clicks slows down as data grows. Roll up per minute:

```sql
INSERT INTO click_minute VALUES (?, ?, ?)
ON CONFLICT (link_id, minute) DO UPDATE SET cnt = click_minute.cnt + EXCLUDED.cnt;
```

A one-day dashboard sums only 1,440 rows; the trade-off is up to a minute of lag. Distinct users can't be summed across days: use HyperLogLog (Redis `PFADD`), about 1% error, a few KB of memory.

## Follow-up questions

- **Atomic update or `@Version`?** Atomic for a plain counter; `@Version` when logic changes several fields.
- **Need exact numbers (billing)?** Run an exact batch count, not HyperLogLog.
- **Trap:** "`synchronized` in Java solves lost updates." Not with several application instances.
