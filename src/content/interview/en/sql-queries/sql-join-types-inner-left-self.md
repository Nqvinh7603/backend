---
title: "What JOIN types are there, and how does INNER JOIN differ from LEFT JOIN?"
level: junior
access: pro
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
  wrong:
    - "`INNER JOIN` keeps only pairs that match in both tables, so the 3 customers without orders disappear."
    - "Reversed: `INNER` is the one that drops unmatched rows, while `LEFT` keeps every row of the left table."
    - "`LEFT JOIN` already keeps unmatched left rows; no `UNION` is needed."
---

## Short answer

`INNER JOIN` keeps only pairs that match in both tables. `LEFT JOIN` keeps every left row, with NULL where the right side has no match. A JOIN combines columns; appending rows is the job of `UNION`.

```mermaid
flowchart TD
  Q["Which rows to keep?"] -->|"only matches"| I["INNER JOIN"]
  Q -->|"every left row"| L["LEFT JOIN"]
  Q -->|"unmatched left rows"| A["Anti-join:<br/>NOT EXISTS"]
  Q -->|"relation in one table"| S["Self join"]
```

**3 points to say:**

1. INNER keeps only matches.
2. LEFT keeps every left row.
3. Self join for relations within one table.

## 1. INNER JOIN drops the 3 customers without orders

`customers` has 10 people and 3 of them have bought nothing. A report written with `INNER JOIN orders` shows only 7 customers, because the other 3 have no order to pair with. Switch to `LEFT JOIN` and all 10 appear, those three with NULL in the order columns.

| Type | Result |
|---|---|
| `INNER` | only rows matching on both sides |
| `LEFT` | all left rows, right matched or NULL |
| `RIGHT` | like `LEFT` with the tables swapped |
| `FULL OUTER` | everything from both sides |
| `CROSS` | every pair, m × n rows |

## 2. LEFT JOIN with `IS NULL` finds products never sold

```sql
SELECT p.id, p.name
FROM product p
LEFT JOIN order_item oi ON oi.product_id = p.id
WHERE oi.product_id IS NULL;   -- products never sold
```

A product that has sold gets a value in `oi.product_id` and is removed by `WHERE`, which leaves only products that matched nothing. This filter is called an anti-join. `NOT EXISTS` gives the same result.

## 3. A self join reads the manager's name from `employee` itself

```sql
SELECT e.name, m.name AS manager
FROM employee e LEFT JOIN employee m ON m.id = e.manager_id;
```

A manager is an employee too, so the table appears twice under two aliases: `e` for the employee, `m` for the manager. The director has a NULL `manager_id`, and an `INNER JOIN` here would drop them from the list.

## Follow-up questions

- **What if you filter a right-table column in `WHERE` after a `LEFT JOIN`?** The NULL rows are dropped and you get an INNER JOIN. To keep them, move the condition into `ON`.
- **How does a 1–N join affect totals?** A customer with 3 orders becomes 3 rows, so `SUM` on a customer column counts it 3 times.
- **Trap:** `UNION` is the wrong tool for keeping unmatched rows. It appends rows and doesn't combine columns.
