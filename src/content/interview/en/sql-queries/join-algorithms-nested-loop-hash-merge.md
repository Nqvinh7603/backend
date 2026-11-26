---
title: "What join algorithms do databases use (nested loop, hash, merge), and when is each chosen?"
level: mid
access: pro
order: 500
tags: [join, query-execution, explain]
posts: [join-algorithm-va-partition, database-erd-join-group-by]
related: [planner-row-estimate-statistics, sql-join-types-inner-left-self, explain-vs-explain-analyze]
---

## Short answer

Three main algorithms: **nested loop** (for each outer row, probe the inner table; ideal when the outer side is small and the inner has an index on the join column), **hash join** (build a hash table from the smaller input, then scan the larger one; good for large `=` joins without indexes), **merge join** (two sorted inputs walked in step; good when both are already ordered by an index). The planner picks based on estimated row counts.

## Deep dive

| | Nested loop | Hash join | Merge join |
|---|---|---|---|
| Cost | O(N × inner probe cost) | O(N + M) | O(N + M) if sorted, plus sorts otherwise |
| Condition | Any (`<`, `LIKE`...) | `=` only | `=` (and some ranges) |
| Memory | Little | Hash table the size of the smaller input | Little |
| First row | Immediately | After the build | After sorting |
| Fits | OLTP, `LIMIT`, few rows | Reports, large joins | Inputs already ordered |

**Why FK columns need indexes:** a nested loop from `orders` (outer) to `order_item` (inner) needs an index on `order_item.order_id`; without it every iteration is a table scan. Deleting a parent row also has to find child rows for the FK check — no index means a seq scan per delete.

**`Batches: 4` on a Hash node:** the hash table didn't fit in `work_mem`, so PostgreSQL split both inputs into 4 batches spilled to temp files and processed them one by one — much slower. Fixes: raise `work_mem` for that session/query, select fewer columns, or fix a misestimate that made the planner build on the wrong side.

**Table order in the JOIN text:** for inner joins it doesn't matter — the planner reorders up to `join_collapse_limit = 8` tables (beyond that it uses the GEQO genetic algorithm or keeps written order). MySQL is similar unless you use `STRAIGHT_JOIN`. Outer joins restrict reordering.

MySQL only gained hash joins in 8.0.18; before that it had nested loops only (plus block nested loop).

## Tips & follow-ups

- Follow-up: "Why did a nested loop run a million iterations?" → the outer side was misestimated.
- Note that `work_mem` applies *per* sort/hash node, per connection — raising it globally risks OOM.
- Reading `Hash Join`, `Hash`, `Batches`, `Memory Usage` in a plan is a plus.
- **Common misconception:** "nested loops are always slow" — for a few dozen rows with an index, they're the fastest choice.
