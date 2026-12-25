---
title: "What join algorithms do databases use (nested loop, hash, merge), and when is each chosen?"
level: mid
access: pro
order: 530
subtopic: query-tuning
tier: extended
tags: [join, query-execution, explain]
posts: [join-algorithm-va-partition, database-erd-join-group-by]
related: [planner-row-estimate-statistics, sql-join-types-inner-left-self, explain-vs-explain-analyze]
quiz:
  question: "Joining two multi-million-row tables on `=` with no suitable index. Which algorithm does the planner usually pick?"
  options:
    - "Hash join: build a hash table from the smaller side, then scan the other"
    - "Nested loop: each outer row scans the whole inner table"
    - "Merge join, because merge join does not need sorted input"
    - "None; you must create an index on the join column first"
  answer: 0
  why: "A hash join suits large joins on `=`: each side is read once. A nested loop only fits when the outer side is small and the inner side has an index; a merge join needs sorted inputs."
  wrong:
    - "With no index each outer row scans the whole inner table: millions times millions of comparisons, so the planner avoids it."
    - "Merge join needs both inputs sorted on the join column. With no index, both tables must be sorted first."
    - "A join does not need an index to run. A hash join only reads each table once."
---

## Short answer

Three join methods: **nested loop** (each outer row looks up the inner table), **hash** (hash the small side, scan the big one), **merge** (both sides sorted). The planner picks by **estimated rows**.

```mermaid
flowchart TD
  Q["Planner estimates<br/>row counts"] -->|"few outer, inner indexed"| N["Nested loop"]
  Q -->|"large join on ="| H["Hash join"]
  Q -->|"both inputs sorted"| M["Merge join"]
```



**3 points to say:**

1. Few rows with an index: nested loop.
2. Big `=` joins: hash.
3. `Batches > 1`: spilled to disk.

## 1. How do the three algorithms differ?

Like pairing up two classes: call each student of class A and search class B's list (nested loop); put class B into numbered boxes, then call class A (hash); line both classes up by name and walk side by side (merge).

| | Nested loop | Hash | Merge |
|---|---|---|---|
| Fits | few rows + index | big `=` joins | both sides sorted |
| Condition | any | `=` only | `=` |
| Memory | little | size of the small side | little |

## 2. Why do foreign key columns need an index?

- A nested loop `orders → order_item` needs an index on `order_item.order_id`; without it, every loop scans the whole table.
- Deleting a parent row must find child rows to check the foreign key.

## 3. What does `Batches: 4` on a Hash node mean?

The hash table **didn't fit in `work_mem`**, so it was split into 4 parts written to disk, much slower. Fix: raise `work_mem` just for that query, select fewer columns, or fix the bad estimate.

## Follow-up questions

- **A nested loop running a million times?** The outer row estimate was wrong.
- **Why not raise `work_mem` globally?** It applies per node, per connection; globally it can exhaust RAM.
- **Trap:** "Nested loops are always slow." With a few dozen rows and an index, they're the fastest.
