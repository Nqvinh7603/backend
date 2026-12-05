---
title: "Databases: ERDs, foreign keys, JOINs and GROUP BY"
description: "Why a SQL report comes out three times too high or drops rows: ERDs and foreign keys for 1-1, 1-n and n-n, ON DELETE, JOINs, GROUP BY, HAVING, the logical order of SELECT, and how to review SQL an AI wrote."
date: 2026-11-17
area: database
level: junior
access: free
kind: concept
series: backend-fundamentals
tags: [erd, foreign-key, join, group-by, sql-execution-order]
---

> **Databases** series: [1. Tables and basic SQL](/en/posts/database) · **2. ERD, joins, GROUP BY** · [3. Normalization](/en/posts/database-phan-2) · [4. Library exercise](/en/posts/database-bai-tap-thu-vien) · [5. Indexes and query performance](/en/posts/database-phan-3) · [6. Transactions and locking](/en/posts/transaction-isolation-locking)

:::summary
```mermaid
flowchart LR
  C["1 customer"] --> O["5 orders"]
  C --> A["3 addresses"]
  O --> J["JOIN both: 15 rows"]
  A --> J
  J --> S["SUM(total) tripled"]
```

- Each relationship becomes one foreign key: 1-1 adds `UNIQUE`, 1-n puts the FK on the many side, n-n uses a junction table.
- JOINs multiply rows along relationships; before `SUM`, `COUNT`, ask what one row now represents.
- Joining two 1-n child tables at once multiplies totals (**fan-out**): aggregate each table first, then join.
- After a LEFT JOIN, conditions on the right table go in `ON`, and you count with `COUNT(right_table_column)`.
- `WHERE` filters rows, `HAVING` filters groups; logical order FROM → WHERE → GROUP BY → HAVING → SELECT → ORDER BY → LIMIT.

**Read on if:** you write reports in SQL or review JOIN and GROUP BY queries an AI wrote.
:::

::::sheet
### Three kinds of relationship
An **ERD** draws entities, attributes and relationships before any `CREATE TABLE`. Each relationship becomes a **foreign key** (FK) or a junction table.

| Relationship | Example | Implementation |
| --- | --- | --- |
| 1-1 | Student and ID card | FK plus `UNIQUE` |
| 1-n | Course with many chapters | FK on the "many" side |
| n-n | Students and subjects | Junction table, composite PK |

### Deleting a parent row
The default `ON DELETE` (`RESTRICT`) **blocks deleting a parent that still has children**. `CASCADE` deletes them too, `SET NULL` clears the child FK.

- Important data (orders): keep `RESTRICT`
- `CASCADE`: one `DELETE` can wipe thousands of rows
- MySQL indexes FK columns itself, PostgreSQL does not

### INNER JOIN and LEFT JOIN
A JOIN pairs rows by the `ON` condition. **INNER** keeps only matches; **LEFT** keeps every left row, with NULL right columns when nothing matches.

```sql
-- Every student, NULL if they borrow nothing
SELECT s.name, b.title
FROM student s
LEFT JOIN book b
  ON b.borrower_id = s.id
 AND b.year > 2020; -- in ON, not in WHERE
```

### GROUP BY and HAVING
`WHERE` filters **rows** before grouping, `HAVING` filters **groups** by aggregate results such as `SUM` or `COUNT`.

```sql
SELECT customer_id, SUM(total) AS spent
FROM orders
WHERE status = 'PAID'
GROUP BY customer_id
HAVING SUM(total) > 10000000;
```

### SELECT evaluation order
We write `SELECT` first, but the DBMS logically processes `FROM` first. That is why **`WHERE` cannot see aliases** while `ORDER BY` can.

```mermaid
flowchart TD
  A["FROM + JOIN"] --> B["WHERE"]
  B --> C["GROUP BY"]
  C --> D["HAVING"]
  D --> E["SELECT, DISTINCT"]
  E --> F["ORDER BY"]
  F --> G["LIMIT"]
```

### Remember
- A 1-1 without `UNIQUE` on the FK is 1-n.
- n-n table: composite PK, plus an index on the second FK.
- After a LEFT JOIN, count with `COUNT(right_column)`.
- Every SELECT column must be grouped or aggregated.
### Interview points
- WHERE vs HAVING? → WHERE filters rows first, HAVING filters groups after.
- Why can't WHERE use an alias? → WHERE runs before SELECT creates it.
- How to model n-n? → A junction table with a composite PK of two FKs.
### Common mistakes
- A right-table condition in `WHERE` turns LEFT JOIN into INNER JOIN.
- Joining two 1-n child tables at once: fan-out multiplies `SUM`.
- `SELECT * ... GROUP BY age`: MySQL 8 rejects it with error 1055.
::::

## 1. The problem

The dashboard says VIP customer Lan spent **45 million** this month; accounting says **15 million**. The SQL runs in 20 ms with no errors, and tests pass because each sample customer has one address. Lan has 5 orders and 3 delivery addresses.

## 2. Key idea

A JOIN doesn't "look up extra info" for each row. It builds a new table where each row is a matching pair, so the **grain** changes: before the JOIN a row is an order, after it a row is an (order, address) pair. Write down "each result row is one ___"; if a JOIN changes that sentence, re-check every `SUM` and `COUNT` after it.

| Bug | Symptom | Root cause |
| --- | --- | --- |
| **Fan-out** | totals doubled, tripled | two 1-n child tables joined at the same level |
| LEFT JOIN becomes INNER | customers with no orders vanish | a right-table condition in `WHERE` |
| `COUNT(*)` after LEFT JOIN | customers with 0 orders show 1 | counting the NULL row |

| Approach | Use when | Don't use when |
| --- | --- | --- |
| INNER JOIN | you only need rows with a match on both sides | you must keep customers who never bought |
| LEFT JOIN | keep every left row, including zeros | the right-table condition sits in `WHERE` |
| Aggregate in a subquery, then join | totals from two or more 1-n child tables | there's only one child table |
| `ON DELETE CASCADE` | children are meaningless without the parent, few rows | orders, payments, enrollments |

## 3. In SQL

```sql
-- Wrong: 5 orders × 3 addresses = 15 rows, SUM tripled
SELECT c.id, SUM(o.total) AS spent, COUNT(a.id) AS addresses
FROM customer c
JOIN orders o  ON o.customer_id = c.id
JOIN address a ON a.customer_id = c.id
GROUP BY c.id;

-- Right: reduce each child table to one row per customer, then join
SELECT c.id, COALESCE(o.spent, 0) AS spent, COALESCE(a.addresses, 0) AS addresses
FROM customer c
LEFT JOIN (SELECT customer_id, SUM(total) AS spent
           FROM orders WHERE status = 'PAID'
           GROUP BY customer_id) o ON o.customer_id = c.id
LEFT JOIN (SELECT customer_id, COUNT(*) AS addresses
           FROM address GROUP BY customer_id) a ON a.customer_id = c.id;
```

The `status = 'PAID'` condition sits in the subquery, so customers who never bought remain with `spent = 0`. JDBC, jOOQ and JPA all send the query as-is, so the bug survives; a Hibernate fetch join of two collections multiplies rows the same way.

::::deep[ERDs, foreign keys and GROUP BY]
- **1-1**: an FK with `UNIQUE` (a user's profile). **1-n**: the FK on the many side (`orders.customer_id`). **n-n**: a junction table with two FKs and a composite primary key (`enrollment(student_id, course_id)`).
- Crow's foot notation: a bar is "one", a crow's foot is "many", a circle is "may be none".
- The default `RESTRICT` blocks deleting a parent with children. `SET NULL` when the child still makes sense without a parent (a course with no teacher yet).
- PostgreSQL doesn't index FK columns automatically; MySQL InnoDB does.
- Every `SELECT` column must be in `GROUP BY`, in an aggregate, or functionally dependent on a grouped primary key (`ONLY_FULL_GROUP_BY` is on by default since MySQL 5.7).
- `SELECT` aliases can't be used in `WHERE` because `WHERE` runs first; MySQL allows them in `HAVING`, PostgreSQL doesn't.
::::

## 4. Working with AI

**Hand to AI:** DDL from an agreed ERD, data with edge cases (a customer with 0 orders, one with 3 addresses), draft report queries, explaining `EXPLAIN`.

**Check yourself in AI-written code:**

- [ ] The sentence "each result row is one ___" appears in a comment or the PR description.
- [ ] No two 1-n child tables are joined and then `SUM`/`COUNT`ed at the same level.
- [ ] After a `LEFT JOIN`, right-table conditions are in `ON`, and counting uses `COUNT(right_table_column)`.
- [ ] Important tables don't use `ON DELETE CASCADE`; every `CASCADE` has a written reason.

## 5. Exercises

### Exercise 1: Review an AI-written report

Requirement: "every customer, with paid-order revenue since the start of 2026 and support ticket count". The AI says "it uses LEFT JOIN, so no customer is missing". Find the bugs, give test data, fix it.

```sql
SELECT c.name, SUM(o.total) AS revenue, COUNT(t.id) AS tickets
FROM customer c
LEFT JOIN orders o ON o.customer_id = c.id
LEFT JOIN ticket t ON t.customer_id = c.id
WHERE o.status = 'PAID' AND o.created_at >= '2026-01-01'
GROUP BY c.id, c.name;
```

::::deep[Solution 1]
- `WHERE o.status = ...` drops every customer with no orders, turning the first LEFT JOIN into an INNER JOIN.
- Orders and tickets are two 1-n children at the same level: 2 orders and 3 tickets make 6 rows; `revenue` triples, `tickets` doubles.
- Test data: customer A has 2 PAID orders (100 + 200) and 3 tickets; customer B has nothing. Expected A = (300, 3), B = (0, 0). The AI's query gives A = (900, 6) and no B.
- Fix as in section 3: aggregate `orders` (with the `PAID` and date conditions inside) and `ticket` in two subqueries, LEFT JOIN them to `customer`, `COALESCE` to 0.
::::

### Exercise 2: Read a data-deletion incident

An admin runs `DELETE FROM teacher WHERE id = 17` for a teacher who left, with no error. An hour later: 6 courses, 3,200 `enrollment` rows and 41,000 `lesson_progress` rows are gone. Last week's AI-written migration set `ON DELETE CASCADE` on every FK "to keep things clean". Diagnose it, say what to do in 15 minutes, fix the root cause.

::::deep[Solution 2]
- **Diagnosis:** a cascade chain teacher → course → chapter → lesson → lesson_progress, plus course → enrollment. The database did exactly what was declared.
- **15 minutes:** disable teacher deletion; restore from backup plus binlog up to just before the `DELETE` (point-in-time recovery) into a separate instance, then copy the lost rows back.
- **Root fix:** `course.teacher_id` uses `SET NULL` or `RESTRICT`; FKs to `enrollment` and `lesson_progress` stay at the default `RESTRICT`. Departing teachers are soft-deleted (`status = 'INACTIVE'`).
::::

## Summary

- Each relationship becomes a foreign key; n-n uses a junction table.
- A JOIN changes the grain; say what a row is before aggregating.
- Two 1-n children: aggregate each first, then join.
- LEFT JOIN: right-table conditions in `ON`, count `COUNT(right_table_column)`.
- `CASCADE` only for children that are meaningless without the parent.

Further reading: [Normalization](/en/posts/database-phan-2).

## Useful phrases for interviews

- "I'd start by identifying the core entities and their relationships, then turn that ERD into tables."
- "This is a one-to-many relationship, so the foreign key goes on the 'many' side."
- "For a many-to-many relationship I'd add a junction table with a composite primary key on both foreign keys."
- "Since we need customers with zero orders as well, this has to be a LEFT JOIN, and I'd count the order id rather than star."
- "WHERE filters rows before grouping; HAVING filters the groups afterwards."
- "Logically the query runs FROM, WHERE, GROUP BY, HAVING, SELECT, ORDER BY, and LIMIT last."
- "Before summing across two child tables, I'd aggregate each one separately to avoid fan-out."
- "I'd put the condition on the right-hand table in the ON clause, so the LEFT JOIN still keeps unmatched rows."
- "After that join the grain changed from one order to one order-address pair, so the sum was inflated."
