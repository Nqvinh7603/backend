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

The planner picks indexes and join types from estimated row counts, so a wrong estimate easily leads to a wrong plan. Fix the statistics. Keep `enable_seqscan = off` for diagnosis in a single session.

```mermaid
flowchart TD
  S["Statistics<br/>from ANALYZE"] --> E["Estimated rows"]
  E --> P["Plan choice:<br/>index, join type"]
  E -->|"estimate 10, actual 1M"| B["Nested loop<br/>1 million loops"]
  B -->|"fix"| F["ANALYZE,<br/>CREATE STATISTICS"]
```

**3 points to say:**

1. The planner chooses a plan from estimated rows.
2. Find the lowest node off by more than 10×.
3. Fix statistics; don't disable seqscan globally.

## 1. An estimate of 10 rows leads to a nested loop

With 10 outer rows, a nested loop looks up the inner table just 10 times, which is a reasonable choice. At run time the outer side returns 1 million rows and that lookup repeats 1 million times.

That 10 was computed from statistics gathered by `ANALYZE` or autovacuum: the `NULL` fraction, the number of distinct values, the most common values and the distribution of the rest.

## 2. Three reasons the row estimate is off

| Cause | Fix |
|---|---|
| Stale stats after big loads or deletes | run `ANALYZE` |
| Related columns (city, district) | `CREATE STATISTICS ... ON city, district` |
| Skewed data, sample too small | `ALTER COLUMN ... SET STATISTICS 1000` |

On the second row: by default the planner treats columns as independent and multiplies their fractions. If a city holds 10% of the rows and one of its districts holds 1%, the planner guesses 0.1% when the truth is 1%.

The last two fixes only take effect after you run `ANALYZE` again.

## 3. Read the plan from the lowest node up

Run `EXPLAIN ANALYZE` and compare estimated `rows` with actual `rows` at each node, starting from the innermost. The first node off by more than 10× is the one to fix. The nodes above it build on that wrong number, so they are usually off as well.

## Follow-up questions

- **When is `enable_seqscan = off` useful?** In a single session, for diagnosis.
- **Should you lower `random_page_cost`?** Yes, on SSDs. A value of 1.1–1.5 describes the hardware better than the default of 4.
- **Trap:** Disabling seqscan globally because of one slow query. The estimate is still wrong, and queries that need a full scan get slower.
