---
title: "What is an index, why does it speed up queries, and why do databases use B+trees?"
level: junior
access: free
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
---

## Short answer

An **index** is an extra structure that keeps one or more columns' values **pre-sorted**, with pointers to the rows, so a lookup takes **a few page reads** instead of a full table scan. Databases use a **B+tree** because it is **short and wide**: a billion-row table needs only **3–4 levels**.

```mermaid
flowchart TD
  R["Root page<br/>hundreds of keys"] --> B["Branch page"]
  B --> L1["Leaf: key + pointer"]
  L1 -->|"linked to next leaf"| L2["Next leaf"]
  L1 -->|"pointer"| D["Row in the table"]
```

**3 points to say:**

1. Index = **pre-sorted data + row pointers**: a few page reads instead of a table scan.
2. **B+tree** fan-out ~500, only **3–4 levels** for a billion rows; **linked leaves** make range scans and sorting cheap.
3. Indexes **slow down writes**; skip them for low-selectivity columns or small tables.

## 1. Why not a binary tree?

| Tree | Branches per node | Height for 1 billion rows |
|---|---|---|
| Binary | 2 | ~30 levels |
| B+tree | ~500 | 3–4 levels |

Each level can be **a random disk read**. In a B+tree the root and branch levels are usually already in RAM.

## 2. How is a B+tree different from a B-tree?

- **Data only in leaves**: inner nodes hold only routing keys, so each page fits more keys and the tree is shorter.
- **Leaves form a linked list**: `BETWEEN`, `>`, `ORDER BY ... LIMIT` find the start, then walk sequentially.
- **Always balanced**: every leaf is at the same depth.

## 3. Which conditions can a B+tree serve?

| Good | Poor |
|---|---|
| `=`, `<`, `>`, `BETWEEN`, `IN` | `LIKE '%abc'` |
| `LIKE 'abc%'` | A function on the column, e.g. `lower(email)` |
| `ORDER BY`, `MIN/MAX` | Negation `<>` |

## 4. When should you **not** add an index?

- **Write-heavy tables**: every `INSERT/UPDATE/DELETE` updates every index; 10 indexes make writes noticeably slower.
- **Low-selectivity columns**: `gender`, `is_active` 95% true; the planner will scan anyway.
- **Small tables** of a few thousand rows: a sequential scan is fast enough.
- **Duplicate indexes**: `(a)` is redundant when `(a, b)` exists.

Indexes also cost disk space and room in the buffer pool.

## Follow-up questions

- **How big is a page?** 8 KB in PostgreSQL, 16 KB in InnoDB.
- **Do indexes slow writes?** Yes, each one adds a write and WAL.
- **How do you find unused indexes?** `pg_stat_user_indexes` with `idx_scan = 0`.
- **So which columns should you index?** Columns that appear often in `WHERE`, `JOIN ... ON`, `ORDER BY` and are highly selective (email, order code); conditions that travel together, like `user_id` + `status`, get a composite index.
- **Trap:** "B+trees get unbalanced, so rebuild them regularly." B+trees are always balanced; rebuilding only fixes bloat.
