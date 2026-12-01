---
title: "Why is a big gap between estimated and actual rows the key plan signal, and should you disable enable_seqscan?"
level: mid
access: pro
order: 520
subtopic: query-tuning
tags: [explain, statistics, query-optimization]
posts: [sql-chay-the-nao-va-execution-plan]
related: [explain-vs-explain-analyze, why-index-not-used-sargable-query, join-algorithms-nested-loop-hash-merge]
quiz:
  question: "`EXPLAIN ANALYZE` shows a node estimated at 10 rows that actually returns 1 million, so the planner chose a nested loop. What is the right fix?"
  options:
    - "`SET enable_nestloop = off` globally so the planner drops nested loops"
    - "Add many more indexes so the planner has more options"
    - "Fix the statistics: `ANALYZE`, `CREATE STATISTICS` for correlated columns"
    - "Raise `work_mem` so the nested loop runs entirely in memory"
  answer: 2
  why: "The plan is wrong because the estimate is wrong, so the root fix is statistics. Turning off nested loops or seqscan globally only forces the planner and breaks other queries that were running fine."
---

## Short answer

Every planner decision (index or table scan, nested loop or hash join, join order) rests on **estimated row counts**. Wrong estimates mean a wrong plan: **fix the statistics**, don't force the planner with `enable_seqscan = off`.

```mermaid
flowchart TD
  S["Statistics<br/>from ANALYZE"] --> E["Estimated rows"]
  E --> P["Plan choice:<br/>index, join type"]
  E -->|"estimate 10, actual 1M"| B["Nested loop<br/>1 million loops"]
  B -->|"fix"| F["ANALYZE,<br/>CREATE STATISTICS"]
```

**3 points to say:**

1. A plan is only as good as the **row estimates**; they drift from **stale stats, correlated columns, skewed data, expressions**.
2. Find the **lowest node off by more than 10x** between estimated and actual `rows` in `EXPLAIN ANALYZE`.
3. **Fix statistics** (`ANALYZE`, `CREATE STATISTICS`, `SET STATISTICS`), don't disable seqscan globally; tune `random_page_cost` to the hardware.

## 1. Where do estimates come from?

From `pg_statistic`, collected by `ANALYZE` or autovacuum:

- **NULL fraction** and **number of distinct values**.
- **Most common values**: the most frequent values and their frequencies.
- **Histogram**: the distribution of the remaining values.

## 2. Why do estimates go wrong?

| Cause | Fix |
|---|---|
| Stale stats after a bulk load or big delete | Run `ANALYZE` |
| Correlated columns: `city = 'Hanoi' AND district = 'Ba Dinh'` multiplied as if independent | `CREATE STATISTICS s (dependencies, ndistinct) ON city, district FROM address` |
| Skewed data the default sample (`default_statistics_target = 100`) misses | `ALTER TABLE ... ALTER COLUMN ... SET STATISTICS 1000` |
| Functions, complex `LIKE`, unknown parameters | Planner falls back to default constants; rewrite or split the step |

## 3. How do you find the misestimate in a plan?

In `EXPLAIN ANALYZE`, find the **lowest node** whose estimated `rows` is off by **more than 10×** from the actual. The error there propagates to every node above it.

## 4. What about `enable_seqscan = off` and `random_page_cost`?

- **`enable_seqscan = off` globally** is a sledgehammer: it fixes one query and breaks those that need a scan. Use it only in a session to diagnose ("would the index be faster?").
- **Lowering `random_page_cost`** from 4 to 1.1–1.5 is **reasonable** on SSD/NVMe or when data fits in RAM: it describes the hardware correctly, it's not a trick.

## Follow-up questions

- **MySQL equivalents?** `ANALYZE TABLE`, histograms (`ANALYZE TABLE ... UPDATE HISTOGRAM ON col`), `innodb_stats_persistent_sample_pages`.
- **The plan changed suddenly at midnight?** Autoanalyze ran after a batch job, or data crossed a threshold.
- **Can you force a plan with hints?** `pg_hint_plan` exists, but it's the last resort.
- **Trap:** "The planner chose wrong, so force it." Usually it chose right for the information it had; the information was wrong.
