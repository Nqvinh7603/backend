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

A nested loop looks up the inner table for each outer row. A hash join hashes the small side, then scans the big one. A merge join walks two sorted inputs together. The planner picks by estimated rows.

```mermaid
flowchart TD
  Q["Planner estimates<br/>row counts"] -->|"few outer, inner indexed"| N["Nested loop"]
  Q -->|"large join on ="| H["Hash join"]
  Q -->|"both inputs sorted"| M["Merge join"]
```

**3 points to say:**

1. Few outer rows, indexed inner side: nested loop.
2. Large join on `=`: hash join.
3. `Batches > 1`: the hash table spilled to disk.

## 1. How nested loop, hash join and merge join read the data

Fetch the 20 newest orders with their `order_item` rows: PostgreSQL looks up each order in the `order_item` index, 20 rounds in all. That is a nested loop. It needs little memory and works with any join condition.

For a report over both full tables, that is far too many lookups. A hash join reads the small side once to build a hash table in memory, then scans the big side and probes the table with each row. It only works for `=` conditions.

A merge join also needs `=`, plus both inputs sorted on the join column. It fits when an index already provides that order. If both tables have to be sorted first, a hash join is usually cheaper.

## 2. Without a foreign key index, a nested loop rescans the table

PostgreSQL doesn't index foreign key columns itself. With no index on `order_item.order_id`, every round of the nested loop scans all of `order_item`. Deleting an order is slow too, because the constraint check has to find child rows.

## 3. `Batches: 4` means the hash table didn't fit in memory

The hash table was larger than `work_mem` allows, so it was split into 4 parts, and the parts waiting their turn went to disk. Check the row estimate first, then select fewer columns or raise `work_mem` for that query only.

## Follow-up questions

- **Why would a nested loop run a million times?** Usually the outer row estimate was far too low.
- **Why not raise `work_mem` globally?** Every sort or hash node in every connection may use that much, so RAM can run out.
- **Trap:** Trying to switch off any nested loop you see in a plan. With a few dozen outer rows and an inner index, it is usually the fastest option.
