---
title: "What is an index, why does it speed up queries, and why do databases use B+trees?"
level: junior
access: free
order: 300
tags: [index, b-tree]
posts: [database-phan-3, index-ben-trong-b-tree-clustered-heap]
related: [composite-index-leftmost-prefix, why-index-not-used-sargable-query, clustered-index-vs-heap-table]
---

## Short answer

An index is an auxiliary data structure that keeps the values of one or more columns sorted, with pointers to the rows, so a lookup takes a few page reads instead of a full table scan. Databases use B+trees because they are very "short and wide": each node is an 8–16 KB page holding hundreds of keys, so a billion-row table needs only 3–4 levels, and linked leaves make range scans and `ORDER BY` efficient.

## Deep dive

**Why not a binary tree?** Each node has only 2 branches → a billion rows means ~30 levels, each potentially a random disk read. A B+tree with fan-out ~500 needs log₅₀₀(10⁹) ≈ 3–4 levels, and the root and branch levels usually sit in RAM.

**B+tree vs B-tree:** data (or row pointers) live only in the leaves; inner nodes hold routing keys only → more keys per page, a shorter tree. Leaves are linked as a list → `BETWEEN`, `>`, `ORDER BY ... LIMIT` find the starting point and then walk sequentially.

A B+tree supports: `=`, `<`, `>`, `BETWEEN`, `IN`, `LIKE 'abc%'`, `ORDER BY`, `MIN/MAX`. It handles poorly: `LIKE '%abc'`, functions wrapped around the column, negation `<>`.

**The cost of an index — when not to add one:**

- Every `INSERT/UPDATE/DELETE` must maintain every relevant index; a table with 10 indexes writes noticeably slower.
- It takes disk space and buffer pool memory.
- Low-selectivity columns (`gender`, `is_active` 95% true) are nearly useless: the planner will scan the table.
- Small tables of a few thousand rows: a sequential scan is fast enough.
- Redundant indexes: `(a)` is unnecessary when `(a, b)` exists.

## Tips & follow-ups

- Concrete numbers (8 KB pages in PostgreSQL, 16 KB in InnoDB, 3–4 levels) make a strong impression.
- Follow-up: "Do indexes slow down writes?" → yes, every index adds a write and WAL.
- Use `pg_stat_user_indexes` (idx_scan = 0) to find unused indexes.
- **Common misconception:** "B+trees get unbalanced and need periodic rebuilds" — B+trees are always balanced; rebuilds only address bloat.
