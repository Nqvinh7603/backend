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

An **index** is a **pre-sorted** copy of some columns plus row pointers, found in **a few reads** instead of a full scan. A **B+tree** is short and wide: a billion rows need **3–4 levels**.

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

## 1. Why a B+tree and not a binary tree?

Like a book's table of contents: chapter, then section, then page, only a few steps however thick the book.

| Tree | Branches per node | Height for 1 billion rows |
|---|---|---|
| Binary | 2 | ~30 levels |
| B+tree | ~500 | 3–4 levels |

Each level can be one disk read, so shorter means faster.

## 2. Which conditions can a B+tree serve?

| Good | Poor |
|---|---|
| `=`, `<`, `>`, `BETWEEN`, `IN` | `LIKE '%abc'` |
| `LIKE 'abc%'` | a function around the column, like `lower(email)` |
| `ORDER BY`, `MIN/MAX` | `<>` |

Leaves are linked in a list, so a range just finds the start and walks forward.

## 3. When should you not add an index?

- **Write-heavy** tables: every write updates every index.
- **Low-variety** columns like `is_active` (95% true).
- **Small** tables of a few thousand rows.
- **Duplicate** indexes: with `(a, b)`, `(a)` is redundant.

## Follow-up questions

- **How big is a page?** 8 KB in PostgreSQL, 16 KB in InnoDB.
- **Finding unused indexes?** `pg_stat_user_indexes` with `idx_scan = 0`.
- **Trap:** "B+trees get unbalanced, so rebuild them regularly." A B+tree is always balanced; rebuilds only fix bloat.
