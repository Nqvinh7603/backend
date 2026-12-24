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

`INNER JOIN` keeps only pairs **matching in both tables**; `LEFT JOIN` keeps **every left row**, with NULL where the right side has no match. JOIN adds **columns**; appending **rows** is `UNION`'s job.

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

## 1. What does each JOIN return?

Like matching a class list with a score list: INNER keeps only students with scores; LEFT keeps the whole class, leaving blanks for those without.

| Type | Result |
|---|---|
| `INNER` | only rows matching on both sides |
| `LEFT` | all left rows + matching right or NULL |
| `FULL OUTER` | everything from both sides |
| `CROSS` | every pair, m × n rows |

## 2. When do you need `LEFT JOIN`?

When you must **keep rows with "nothing"**, or find **things that never happened**:

```sql
SELECT p.id, p.name
FROM product p
LEFT JOIN order_item oi ON oi.product_id = p.id
WHERE oi.product_id IS NULL;   -- products never sold
```

## 3. What is a self join for?

When the relation lives **inside one table**, such as employees and managers:

```sql
SELECT e.name, m.name AS manager
FROM employee e LEFT JOIN employee m ON m.id = e.manager_id;
```

## Follow-up questions

- **Filtering the right table in `WHERE` after `LEFT JOIN`?** It becomes an INNER JOIN; move the condition into `ON`.
- **What does a 1–N join do?** Parent rows repeat, so the parent's `SUM` and `COUNT` can be wrong.
- **Trap:** "Use `UNION` to keep unmatched rows." `UNION` appends rows; it doesn't combine columns.
