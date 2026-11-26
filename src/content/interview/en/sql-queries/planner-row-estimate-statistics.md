---
title: "Why is a big gap between estimated and actual rows the key plan signal, and should you disable enable_seqscan?"
level: mid
access: pro
order: 410
tags: [explain, statistics, query-optimization]
posts: [sql-chay-the-nao-va-execution-plan]
related: [explain-vs-explain-analyze, why-index-not-used-sargable-query, join-algorithms-nested-loop-hash-merge]
---

## Short answer

Every planner decision — index vs table scan, nested loop vs hash join, join order — rests on estimated row counts. If it estimates 10 and gets 1 million, it picks a nested loop that runs a million iterations instead of a hash join, and the query is thousands of times slower. Fix the cause (statistics) rather than forcing the planner with `enable_seqscan = off`.

## Deep dive

The planner estimates from `pg_statistic` (gathered by `ANALYZE`/autovacuum): NULL fraction, distinct count, most common values, histograms. Common causes of misestimates:

- **Stale statistics:** right after a bulk load or mass delete with no `ANALYZE`.
- **Correlated columns:** `WHERE city = 'Hanoi' AND district = 'Ba Dinh'` — the planner multiplies the probabilities as if independent → a gross underestimate. Fix: `CREATE STATISTICS s (dependencies, ndistinct) ON city, district FROM address`.
- **Skewed distributions** beyond `default_statistics_target = 100`: raise it per column with `ALTER TABLE ... ALTER COLUMN ... SET STATISTICS 1000`.
- **Expressions/functions**, complex `LIKE`, values from materialized CTEs or unknown parameters: the planner falls back to default constants.

How to find it: in `EXPLAIN ANALYZE`, find the *lowest* node where estimated `rows` is off by more than 10x; the error propagates upward from there.

**About `enable_seqscan = off` and `random_page_cost`:** disabling seqscan globally is a sledgehammer — it fixes one query and breaks those that should scan. Use it only in a session to diagnose ("would an index be faster?"). Lowering `random_page_cost` from the default 4 to 1.1–1.5 *is* reasonable on SSD/NVMe or when data fits in RAM — that describes the hardware correctly, it isn't a hack.

## Tips & follow-ups

- MySQL equivalents: `ANALYZE TABLE`, histograms (`ANALYZE TABLE ... UPDATE HISTOGRAM ON col`), `innodb_stats_persistent_sample_pages`.
- Follow-up: "The plan changed suddenly overnight?" → autoanalyze after a batch job, or data crossing a threshold.
- `pg_hint_plan` exists but is a last resort.
- **Common misconception:** "the planner picked wrong, so force it" — usually the planner is right given its information; the information is wrong.
