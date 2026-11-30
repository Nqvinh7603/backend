---
title: "How do you update counters and click statistics correctly and fast?"
level: mid
access: pro
order: 510
subtopic: domain-cases
tags: [counter, lost-update, aggregation, hyperloglog]
posts: [data-modeling-case-study-da-ngon-ngu-sap-xep-lich, quy-trinh-data-modeling-va-table-template]
related: [sql-view-vs-materialized-view, btree-lsm-columnar-storage-engines]
---

## Short answer

**Don't read-modify-write in Java**: two requests read the same value, both add one, both write, and one increment is lost (a **lost update**). Use an **atomic** update `SET cnt = cnt + 1`, or `@Version`. A dashboard shouldn't `COUNT(*)` the event table on every load: **pre-aggregate** per minute/hour. Counting distinct users over billions of events: **HyperLogLog**.

## 1. How does a lost update happen?

```java
// WRONG: two threads both read 10, both write 11
Post p = repo.findById(id).orElseThrow();
p.setViews(p.getViews() + 1);

// RIGHT: atomic in the DB
@Modifying
@Query("update Post p set p.views = p.views + 1 where p.id = :id")
int incrementViews(long id);
```

## 2. What if the counter is too hot?

A viral post turns **one row into a lock hotspot**.

- **Split into slots**: N rows `(post_id, slot)`, increment a random slot, `SUM` on read.
- **Count in Redis** (`INCR`) and flush to the DB periodically.

## 3. Why does a dashboard need pre-aggregation?

`COUNT(*)` grows linearly with events (2 million clicks take about 200 ms), and the dashboard is opened constantly.

```sql
-- click_minute(link_id, minute, cnt), batched upserts
INSERT INTO click_minute VALUES (?, ?, ?)
ON CONFLICT (link_id, minute) DO UPDATE SET cnt = click_minute.cnt + EXCLUDED.cnt;
-- a one-day dashboard sums just 1,440 rows
```

The cost: data **up to a minute late**, and late-arriving events must be handled.

## 4. How do you count distinct users?

Distinct users **don't add up** across days (the same user appears on many days), and exact counting needs memory proportional to users.

| Method | Memory | Error |
|---|---|---|
| Exact count | Proportional to users | 0 |
| HyperLogLog (Redis `PFADD`/`PFMERGE`, `postgresql-hll`, ClickHouse `uniq`) | A few KB per sketch | ~1% |

Merge 30 daily sketches for a 30-day estimate. When it must be exact (billing), run a batch job.

## Summary

- Counters: `SET cnt = cnt + 1` in the DB, no read-modify-write.
- Hot rows: split into slots, or Redis then flush.
- Dashboards: summary tables per minute/hour.
- Distinct counts at scale: HyperLogLog.

## Follow-up questions

- **Atomic update or optimistic locking?** Atomic for plain counters; `@Version` when updating several fields by logic.
- **What do you settle before designing?** Acceptable freshness (1 minute?); separate the event write path (append-only, maybe via Kafka) from the stats read path.
- **Trap:** "`synchronized` in Java fixes lost updates." Not with more than one application instance.
