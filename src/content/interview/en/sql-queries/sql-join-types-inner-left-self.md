---
title: "What JOIN types are there, and how does INNER JOIN differ from LEFT JOIN?"
level: junior
access: free
order: 210
subtopic: joins-subqueries
tags: [join, sql-basics]
posts: [bai-tap-sql-join-group-by, database-erd-join-group-by]
related: [left-join-filter-on-vs-where, join-fan-out-aggregation-wrong-sum, join-algorithms-nested-loop-hash-merge, sql-union-vs-union-all]
quiz:
  question: "`customers` has 10 customers, 3 with no orders. For those 3, how do `INNER JOIN orders` and `LEFT JOIN orders` differ?"
  options:
    - "Both keep those 3 customers, with NULL order columns"
    - "`INNER` drops those 3; `LEFT` keeps them with NULL order columns"
    - "`INNER` keeps them with NULL columns; `LEFT` drops those 3"
    - "Both drop them; you need `UNION` to keep them"
  answer: 1
  why: "`INNER JOIN` keeps only pairs that match in both tables; `LEFT JOIN` keeps every left row and fills unmatched right columns with NULL. `UNION` appends rows; it is not how you keep unmatched rows."
---

## Short answer

`INNER JOIN` keeps only row pairs that **match in both tables**; `LEFT JOIN` keeps **every left row**, with unmatched right columns as NULL. JOIN combines **horizontally** (adds columns); appending rows is `UNION`'s job.

```mermaid
flowchart TD
  Q["Which rows to keep?"] -->|"only matches"| I["INNER JOIN"]
  Q -->|"every left row"| L["LEFT JOIN"]
  Q -->|"unmatched left rows"| A["Anti-join:<br/>NOT EXISTS"]
  Q -->|"relation in one table"| S["Self join"]
```

**3 points to say:**

1. **`INNER`** keeps only rows matching in both tables; **`LEFT`** keeps every left row, unmatched right side becomes NULL.
2. Anti-join: **`LEFT JOIN ... WHERE right.id IS NULL`** or **`NOT EXISTS`**.
3. **Self join** for relations within one table (employee and manager); JOIN adds **columns**, `UNION` adds **rows**.

## 1. What does each JOIN return?

| Type | Result |
|---|---|
| `INNER` | Only rows matching on both sides |
| `LEFT` | All left rows + matching right rows or NULL |
| `RIGHT` | The mirror of LEFT (rarely used; rewrite as LEFT) |
| `FULL OUTER` | All rows from both sides (MySQL lacks it; `UNION` two LEFT joins) |
| `CROSS` | Cartesian product m × n |

## 2. When do you need a `LEFT JOIN`?

When you must **keep records that have nothing**: every customer with their order count, including those who never bought. Or find **things that never happened** (an anti-join):

```sql
SELECT p.id, p.name
FROM product p
LEFT JOIN order_item oi ON oi.product_id = p.id
WHERE oi.product_id IS NULL;   -- products never sold
```

## 3. What is a self join for?

When the relationship lives **inside one table**, e.g. employees and managers:

```sql
SELECT e.name, m.name AS manager
FROM employee e LEFT JOIN employee m ON m.id = e.manager_id;
-- The CEO has no manager: manager = NULL
```

## Follow-up questions

- **What if you filter the right table in `WHERE` after a `LEFT JOIN`?** It becomes an INNER JOIN; move the condition into `ON`.
- **How do 1–N joins affect totals?** They multiply rows, making parent `SUM`/`COUNT` wrong.

::::deep[One small dataset, run through every JOIN type]
`customer`: (1, An), (2, Binh), (3, Chi). `orders`: (10, customer 1), (11, customer 1), (12, customer 4).

| Query | Rows | Rows returned |
|---|---|---|
| `customer c JOIN orders o ON o.customer_id = c.id` | 2 | An–10, An–11 |
| `customer c LEFT JOIN orders o ON ...` | 4 | An–10, An–11, Binh–NULL, Chi–NULL |
| `customer c RIGHT JOIN orders o ON ...` | 3 | An–10, An–11, NULL–12 |
| `customer c FULL JOIN orders o ON ...` | 5 | An–10, An–11, Binh–NULL, Chi–NULL, NULL–12 |
| `customer c CROSS JOIN orders o` | 9 | 3 × 3 pairs |

Points worth making in an interview:

- An appears **twice** because of two orders: a 1–N join multiplies the parent's rows.
- Order 12 points to customer 4, who **doesn't exist**: only RIGHT/FULL show it; it is a sign of a missing foreign key.
- MySQL has no `FULL JOIN`: write `LEFT JOIN ... UNION ALL` the `RIGHT JOIN ... WHERE c.id IS NULL` part.
- `JOIN ... USING (col)` and `NATURAL JOIN` match on column names; `NATURAL JOIN` is dangerous because adding a same-named column (like `created_at`) silently changes the join condition.
::::
