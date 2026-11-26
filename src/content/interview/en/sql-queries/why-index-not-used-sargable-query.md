---
title: "Why does a query still do a Seq Scan despite an index, and is a Seq Scan always bad?"
level: junior
access: free
order: 310
tags: [index, query-optimization, explain]
posts: [explain-analyze-postgres-thuc-hanh, sql-chay-the-nao-va-execution-plan, bai-tap-sql-join-group-by]
related: [how-database-index-works-btree, composite-index-leftmost-prefix, planner-row-estimate-statistics]
---

## Short answer

Two groups of reasons: either the index *can't be used* (a function or arithmetic around the column, implicit casts, `LIKE '%abc'`, wrong composite column order), or the planner *chooses not to* because the condition matches too many rows, the table is tiny, or statistics are wrong. A Seq Scan isn't bad when you need most of the table: reading sequentially beats millions of random hops through an index.

## Deep dive

**Non-sargable conditions** (can't use the index):

```sql
-- Gets slower over time: function on the column
WHERE DATE(created_at) = CURDATE()
-- Fix: a range on the bare column
WHERE created_at >= CURDATE() AND created_at < CURDATE() + INTERVAL 1 DAY
```

Similar cases: `WHERE amount * 1.1 > 100`, `WHERE lower(email) = ?`, `WHERE phone = 0912...` when `phone` is `varchar` (implicit cast), `WHERE a = ? OR b = ?` with no index on `b`.

When you must use a function, create an **expression index**: `CREATE INDEX ON users (lower(email))`. When queries only touch a small slice of data, use a **partial index**: `CREATE INDEX ON orders (created_at) WHERE status = 'PENDING'` — small and cheap to maintain.

**LIKE in PostgreSQL:** `LIKE 'abc%'` uses a B-tree only with the `C` collation or an index built with `text_pattern_ops`. `LIKE '%abc%'` needs GIN with `pg_trgm`.

**The planner reasonably picks a Seq Scan when** the condition matches more than ~5–10% of the table, the table is a few pages, or many rows need all columns. It's unreasonable when estimated `rows` is far from actual → run `ANALYZE` and review statistics.

## Tips & follow-ups

- Quick checklist: function on the column, casts, leading wildcard, leftmost prefix, low selectivity, stale stats.
- Follow-up: "Can you force the planner to use the index?" → fine for experiments, but fix the root cause.
- Run `EXPLAIN ANALYZE` to compare estimated vs actual `rows`.
- **Common misconception:** a Seq Scan means "add an index" — for a report reading 60% of the table, an index only makes it slower.
