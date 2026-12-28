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

Let the DB do the addition with `SET cnt = cnt + 1` instead of reading into Java and writing back. Dashboards read a pre-aggregated table; for distinct users, use HyperLogLog.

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

## 1. Lost updates when Java increments `views`

The `views` column is 100 and two people open the post together. A plain `SELECT` takes no row lock, so both requests read 100, both write 101, and one view is lost.

```java
Post p = repo.findById(id).orElseThrow();   // WRONG: two requests both read 100
p.setViews(p.getViews() + 1);               // both write 101

@Modifying @Query("update Post p set p.views = p.views + 1 where p.id = :id")
int incrementViews(long id);                // RIGHT: the DB adds, nothing lost
```

An `UPDATE` does lock the row: the second request waits for the first to commit, then adds to the new value and gets 102.

## 2. Split into slots when every `UPDATE` hits one row

A viral post makes its `UPDATE`s queue for the lock on a single row. You can split the counter into N rows `(post_id, slot)`, write to a random slot and `SUM` them on read. For view counts, `INCR` in Redis with a periodic flush to the DB is faster, but a Redis crash can lose whatever wasn't flushed.

## 3. A `click_minute` table instead of `COUNT(*)`

`COUNT(*)` on the click table slows down as data grows. Collect clicks in memory and write once a minute:

```sql
INSERT INTO click_minute VALUES (?, ?, ?)
ON CONFLICT (link_id, minute) DO UPDATE SET cnt = click_minute.cnt + EXCLUDED.cnt;
```

A one-day chart for one link reads at most 1,440 rows, and in exchange the numbers lag by about a minute.

## 4. HyperLogLog counts distinct users across days

A user who clicks on both Monday and Tuesday is counted twice if you add the two daily numbers. `PFADD` into one key per day, then run `PFCOUNT` over both keys. The standard error is 0.81%, and each key takes at most about 12 KB.

## Follow-up questions

- **Atomic update or `@Version`?** Atomic for a plain counter; `@Version` when logic changes several fields.
- **Need exact numbers for billing?** Run a batch count over the raw data, not HyperLogLog.
- **Trap:** Wrapping the read and write in `synchronized` only locks inside one JVM. Run two instances and you still lose counts.
