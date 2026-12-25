---
title: "Why is a big gap between estimated and actual rows the key plan signal, and should you disable enable_seqscan?"
level: mid
access: pro
order: 520
subtopic: query-tuning
tier: extended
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
  wrong:
    - "The estimate stays wrong; the planner is only forced. A global switch also slows queries that need a nested loop."
    - "The planner chose badly because the row estimate is wrong, not for lack of indexes. More indexes only slow writes."
    - "`work_mem` is for sorts and hashes. The nested loop is slow because it loops a million times, not for lack of memory."
---

## Short answer

The planner chooses index or full scan, nested loop or hash join, from **estimated row counts**. Wrong estimates mean wrong plans: **fix the statistics**, don't force the planner with `enable_seqscan = off`.

```mermaid
flowchart TD
  S["Statistics<br/>from ANALYZE"] --> E["Estimated rows"]
  E --> P["Plan choice:<br/>index, join type"]
  E -->|"estimate 10, actual 1M"| B["Nested loop<br/>1 million loops"]
  B -->|"fix"| F["ANALYZE,<br/>CREATE STATISTICS"]
```



**3 points to say:**

1. Plan quality depends on estimates.
2. Find the lowest node off by more than 10×.
3. Fix statistics, never disable seqscan globally.

## 1. Where do estimates come from?

Like guessing party guests from last year's notebook: if the notebook is old or wrong, you order the wrong amount of food.

Statistics are gathered by `ANALYZE` (or autovacuum): NULL fraction, number of distinct values, most common values, value distribution.

## 2. Why are estimates off?

| Cause | Fix |
|---|---|
| Stale stats after big loads or deletes | run `ANALYZE` |
| Related columns (city, district) | `CREATE STATISTICS ... ON city, district` |
| Skewed data, sample too small | `ALTER COLUMN ... SET STATISTICS 1000` |

## 3. How do you find the bad estimate?

In `EXPLAIN ANALYZE`, find the **lowest node** whose estimated `rows` is off **more than 10×** from actual; the error spreads to every node above it.

## Follow-up questions

- **When is `enable_seqscan = off` OK?** Only in one session to diagnose; globally it breaks other queries.
- **Is lowering `random_page_cost` a hack?** No; 1.1–1.5 on SSDs correctly describes the hardware.
- **Trap:** "The planner chose wrong, so force it." Usually the planner is right for the information it has; the information is wrong.
