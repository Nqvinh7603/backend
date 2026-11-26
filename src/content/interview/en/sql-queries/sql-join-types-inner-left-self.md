---
title: "What JOIN types are there, how does INNER differ from LEFT JOIN, and UNION from JOIN?"
level: junior
access: free
order: 100
tags: [join, sql-basics]
posts: [bai-tap-sql-join-group-by, database-erd-join-group-by]
related: [left-join-filter-on-vs-where, join-fan-out-aggregation-wrong-sum, join-algorithms-nested-loop-hash-merge]
---

## Short answer

`INNER JOIN` keeps only row pairs that match on both sides; `LEFT JOIN` keeps every left row and fills unmatched right columns with NULL. There are also `RIGHT`, `FULL OUTER`, `CROSS JOIN` and self joins (a table joined to itself). A JOIN combines tables horizontally (adds columns), while `UNION` stacks results vertically (adds rows).

## Deep dive

| Type | Result |
|---|---|
| `INNER` | Only rows matching on both sides |
| `LEFT` | All left rows + matching right or NULL |
| `RIGHT` | Mirror of LEFT (rarely used, rewrite as LEFT) |
| `FULL OUTER` | All rows from both (MySQL lacks it; `UNION` two LEFT joins) |
| `CROSS` | Cartesian product m × n |

You need `LEFT JOIN` whenever "nothing" must still appear: list every customer with their order count, including those who never bought; find products never sold (anti-join):

```sql
SELECT p.id, p.name
FROM product p
LEFT JOIN order_item oi ON oi.product_id = p.id
WHERE oi.product_id IS NULL;
```

**Self join:** employees and managers in one table `employee(id, name, manager_id)`:

```sql
SELECT e.name, m.name AS manager
FROM employee e LEFT JOIN employee m ON m.id = e.manager_id;
```

**UNION vs UNION ALL:** both concatenate results with the same number of columns and compatible types. `UNION` removes duplicates (requires a sort or hash, extra cost), `UNION ALL` keeps every row and is faster. Default to `UNION ALL` unless you really need deduplication.

## Tips & follow-ups

- Follow-up: "What if you filter the right table in `WHERE` after a `LEFT JOIN`?" → it becomes an INNER JOIN.
- Anti-joins can also be written with `NOT EXISTS`, which is NULL-safe unlike `NOT IN`.
- Mention that 1–N joins multiply rows, which affects `SUM`/`COUNT`.
- **Common misconception:** `UNION` and `UNION ALL` differ only in speed — they return different results when duplicates exist.
