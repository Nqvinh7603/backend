---
title: "How do you update counters and click statistics correctly and fast?"
level: mid
access: pro
order: 1110
tags: [counter, lost-update, aggregation, hyperloglog]
posts: [data-modeling-case-study-da-ngon-ngu-sap-xep-lich, quy-trinh-data-modeling-va-table-template]
related: [sql-view-vs-materialized-view, btree-lsm-columnar-storage-engines]
---

## Short answer

Never read-modify-write in Java: two requests read the same value, both add one, both write, and one increment is lost (lost update). Use an atomic `UPDATE ... SET cnt = cnt + 1`, or `@Version` so one side fails and retries. A dashboard should not run `COUNT(*)` over the event table on every load; pre-aggregate per minute/hour. To count distinct users over billions of events, use HyperLogLog.

## Deep dive

### Lost update

```java
// WRONG: two threads both read 10, both write 11
Post p = repo.findById(id).orElseThrow();
p.setViews(p.getViews() + 1);

// RIGHT: atomic in the DB
@Modifying
@Query("update Post p set p.views = p.views + 1 where p.id = :id")
int incrementViews(long id);
```

A very hot counter (a viral post) turns one row into a lock hotspot. Fixes: split it into N sub-rows `(post_id, slot)`, increment a random slot and `SUM` on read; or count in Redis (`INCR`) and flush to the DB periodically.

### Pre-aggregation

`COUNT(*)` grows linearly with events (2 million clicks ≈ 200 ms) while dashboards are opened constantly. A `click_minute(link_id, minute, cnt)` table updated by batched upserts means a one-day dashboard sums only 1,440 rows. The price is up to a minute of staleness and handling late events.

### Distinct counts

Distinct users cannot be summed across days (the same user appears on many days), and exact counting needs memory proportional to users. HyperLogLog: one sketch of a few KB per day, merging 30 sketches gives a 30-day estimate within ~1% error (Redis `PFADD`/`PFMERGE`, the `postgresql-hll` extension, ClickHouse `uniq`). If you need exact numbers (billing), run a batch job.

## Tips & follow-ups

- Follow-up: "Optimistic locking or atomic update?" — atomic for plain counters; `@Version` when updating several fields with logic.
- Senior point: separate the event write path (append-only, possibly via Kafka) from the statistics read path.
- State the acceptable freshness (1 minute?) before choosing a design.
- **Common misconception:** Java `synchronized` fixes lost updates — not once you run multiple application instances.
