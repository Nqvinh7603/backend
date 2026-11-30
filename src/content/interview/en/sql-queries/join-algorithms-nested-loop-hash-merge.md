---
title: "What join algorithms do databases use (nested loop, hash, merge), and when is each chosen?"
level: mid
access: pro
order: 530
subtopic: query-tuning
tags: [join, query-execution, explain]
posts: [join-algorithm-va-partition, database-erd-join-group-by]
related: [planner-row-estimate-statistics, sql-join-types-inner-left-self, explain-vs-explain-analyze]
---

## Short answer

There are three algorithms: **nested loop** (each outer row probes the inner table; good when the outer side is small and the inner has an index), **hash join** (build a hash table from the smaller input, scan the larger; good for big `=` joins), **merge join** (two sorted inputs walked in step). The planner picks by **estimated row counts**.

## 1. How do they compare?

| Aspect | Nested loop | Hash join | Merge join |
|---|---|---|---|
| Cost | N × inner probe cost | N + M | N + M if sorted, plus sorts if not |
| Condition | Anything (`<`, `LIKE`...) | `=` only | `=` (and some ranges) |
| Memory | Little | Hash table the size of the small side | Little |
| First row | Immediately | After the build | After sorting |
| Good for | OLTP, `LIMIT`, few rows | Reports, big joins | Inputs already ordered |

## 2. Why do foreign key columns need an index?

- A **nested loop** from `orders` → `order_item` needs an index on `order_item.order_id`; without it, every loop is a table scan.
- **Deleting a parent** must find child rows for the FK check; no index means a seq scan per delete.

## 3. What does `Batches: 4` on a Hash node mean?

The hash table **didn't fit in `work_mem`**, so PostgreSQL split both inputs into 4 parts on temp disk and processed them one by one: much slower.

- Raise `work_mem` **for that session/query only**.
- Select fewer columns.
- Fix the misestimate that made the planner build on the wrong side.

## 4. Does the order you write tables in a `JOIN` matter?

For inner joins, **no**: the planner reorders up to `join_collapse_limit = 8` tables; beyond that it keeps the written order, and when the count exceeds `geqo_threshold` (12 by default) it uses the GEQO genetic algorithm. MySQL also reorders unless you use `STRAIGHT_JOIN`. **Outer joins** restrict reordering.

## Summary

- Nested loop: few rows + index. Hash: big `=` joins. Merge: sorted inputs.
- FK columns need an index for both joins and parent deletes.
- `Batches > 1`: the hash spilled to disk; check `work_mem` and estimates.
- Written order of inner joins doesn't matter (up to a limit).
- MySQL has hash join since 8.0.18.

## Follow-up questions

- **Why is a nested loop running a million iterations?** The outer row estimate was wrong.
- **Why not raise `work_mem` globally?** It applies to **each** sort/hash node, per connection; raising it globally risks OOM.
- **Trap:** "Nested loops are always slow." With a few dozen rows and an index, they're the fastest choice.

::::deep[MySQL before 8.0.18]
Before 8.0.18, MySQL had only nested loop and its block nested loop variant (read a block of outer rows into the join buffer, then scan the inner table once per block). From 8.0.18, hash join replaced block nested loop for `=` joins without an index. In a PostgreSQL plan, the `Hash` node also prints `Memory Usage` and `Buckets`; being able to read them is a plus in interviews.
::::
