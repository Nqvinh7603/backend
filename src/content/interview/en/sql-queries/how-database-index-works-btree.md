---
title: "What is an index, why does it speed up queries, and why do databases use B+trees?"
level: junior
access: pro
order: 410
subtopic: indexes
tags: [index, b-tree]
posts: [database-phan-3, index-ben-trong-b-tree-clustered-heap]
related: [composite-index-leftmost-prefix, why-index-not-used-sargable-query, clustered-index-vs-heap-table]
quiz:
  question: "Why does finding one key in a billion-row table through a B+tree take only a few page reads?"
  options:
    - "A B+tree always fits entirely in RAM, so no disk reads are needed"
    - "A B+tree is a balanced binary tree, so it takes only about 30 steps"
    - "The index hashes the key straight to the row, so it takes one step"
    - "Each page holds hundreds of keys; the tree is wide, so only 3–4 levels deep"
  answer: 3
  why: "A fan-out of about 500 keys per page makes the tree short and wide: 3–4 levels cover a billion rows. A binary tree would need about 30 levels, roughly 30 page reads, which is why databases do not use one."
  wrong:
    - "The index of a billion-row table is often larger than RAM. Few reads come from a shallow tree, not from being in memory."
    - "A B+tree is not binary: each node has hundreds of children. A binary tree is what would need about 30 page reads."
    - "A B+tree does not hash; it compares keys from root to leaf. Hashing straight to a location is a hash index, a different type."
---

## Short answer

An index is a pre-sorted copy of some columns plus pointers to the rows, so a lookup takes a few reads instead of a full table scan. Databases use a B+tree because it is short and wide: a billion rows need only 3–4 levels.

```mermaid
flowchart TD
  R["Root page<br/>hundreds of keys"] --> B["Branch page"]
  B --> L1["Leaf: key + pointer"]
  L1 -->|"linked to next leaf"| L2["Next leaf"]
  L1 -->|"pointer"| D["Row in the table"]
```

**3 points to say:**

1. Sorted values + row pointers.
2. Linked leaves: cheap ranges.
3. Indexes slow down writes.

## 1. A B+tree finds one key in a billion rows through 3–4 levels

For `WHERE id = 734512`, the database reads the root page, compares keys to pick a child page, goes down to a leaf and follows the pointer to the row in the table. Each level is one page read.

A page holds hundreds of keys. Take 500 to keep the math easy: three levels cover 500 × 500 × 500 = 125 million keys, and a fourth takes that to 62.5 billion. A binary tree has only two branches per node, so a billion rows need about 30 levels, or about 30 page reads.

## 2. Conditions a B+tree can and can't serve well

Keys are in order and the leaves are linked. A range such as `BETWEEN` only needs to find the starting point and read on into the next leaf.

| Good | Poor |
|---|---|
| `=`, `<`, `>`, `BETWEEN`, `IN` | `LIKE '%abc'` |
| `LIKE 'abc%'` | a function around the column, like `lower(email)` |
| `ORDER BY`, `MIN/MAX` | `<>` |

In PostgreSQL, `LIKE 'abc%'` needs an index with the `C` collation or one declared with `text_pattern_ops`.

## 3. When not to add an index

Every `INSERT` also has to write to the table's indexes. Think twice when you have:

- A table that is written a lot and read little.
- A column with few values, like `is_active` where 95% of rows are `true`.
- A small table of a few thousand rows.
- A duplicate: with `(a, b)` in place, `(a)` is usually redundant.

## Follow-up questions

- **How big is a page?** 8 KB in PostgreSQL, 16 KB in InnoDB.
- **How do you find unused indexes?** Look in `pg_stat_user_indexes` for rows with `idx_scan = 0`.
- **Trap:** Scheduling a weekly index rebuild for fear of an unbalanced tree wastes resources. A B+tree keeps itself balanced on every write; rebuild only when the index is bloated.
