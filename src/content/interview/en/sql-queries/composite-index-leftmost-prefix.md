---
title: "Which queries can a composite index (a, b, c) serve, and how should you order its columns?"
level: mid
access: free
order: 320
tags: [index, composite-index]
posts: [explain-analyze-postgres-thuc-hanh, database-phan-3, index-ben-trong-b-tree-clustered-heap]
related: [how-database-index-works-btree, covering-index-and-scan-types, sql-top-n-per-group]
---

## Short answer

A composite index sorts by `a`, then by `b` within each `a`, then by `c` — like a phone book sorted by surname then first name. It serves conditions on the leftmost prefix: `a`, `a + b`, `a + b + c`; `WHERE b = ?` alone usually can't seek. Ordering rule: equality (`=`) columns first, then the column used for `ORDER BY` or a range comparison last.

## Deep dive

| Query | Uses index `(a, b, c)`? |
|---|---|
| `a = 1` | Yes |
| `a = 1 AND b = 2` | Yes |
| `a = 1 AND c = 3` | Seek on `a`, filter `c` on the entries (no seek on `c`) |
| `b = 2` | No direct seek. Skip scan (MySQL 8.0.13+, PostgreSQL 18+) jumps through each value of `a`, worth it only when `a` has few values; PostgreSQL 17 and earlier can only scan the whole index |
| `a = 1 ORDER BY b` | Yes, the Sort disappears |
| `a > 1 AND b = 2` | Seek on `a`, `b` only filters |

**A range "cuts" the index:** after a range column, later columns are no longer contiguous in sort order. So for `WHERE status = ? AND created_at > ? ORDER BY created_at`, choose `(status, created_at)`, not `(created_at, status)`.

**Trick question:** does `(a, b)` let `WHERE a BETWEEN x AND y ORDER BY b` skip the Sort? **No** — `b` is ordered within each `a` value, but across several `a` values `b` has no global order. Only `a = const` removes the Sort. With a small `LIMIT`, an index on `(b)` filtering `a` can be better.

**Selectivity:** "most selective column first" is a secondary rule; what matters more is which columns always appear as `=` in the queries. One `(tenant_id, created_at)` index serves most multi-tenant queries.

## Tips & follow-ups

- Design indexes from real queries, not from tables: list the top queries by total time.
- One good composite index can replace several single-column ones; PostgreSQL's BitmapAnd can combine singles but less efficiently.
- `ORDER BY a ASC, b DESC` needs an index on `(a, b DESC)`.
- **Common misconception:** "the order of conditions in `WHERE` must match the index column order" — the optimizer ignores written order, only which columns are present.
