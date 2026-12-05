---
title: "SQL practice: joins, GROUP BY and NULL traps on a library database"
description: "Why a SQL query runs without errors and still gives wrong numbers: a LEFT JOIN that became an INNER JOIN, COUNT(*) counting empty rows, NOT IN meeting a NULL, a predicate that can't use an index. How to review AI-written queries on a library database."
date: 2026-11-17
area: database
level: mid
access: pro
kind: practice
series: backend-fundamentals
tags: [left-join, group-by-having, window-functions, normalization, sargable]
---

> **Backend practice** series: [1. Requirements and data design](/en/posts/pet-project-thuc-hanh) · [2. APIs and overbooking](/en/posts/pet-project-api-va-trien-khai) · [3. Interview review](/en/posts/pet-project-thuc-hanh-phan-2) · [4. Recursion and sorting](/en/posts/bai-tap-de-quy-va-sap-xep) · **5. SQL exercises** · [6. SQL on the E-Learning database](/en/posts/bai-tap-sql-e-learning)

:::summary
```mermaid
flowchart LR
  A["FROM / JOIN"] --> B["WHERE"] --> C["GROUP BY"] --> D["HAVING"] --> E["SELECT"] --> F["ORDER BY / LIMIT"]
```

- SQL answers the question you wrote, not the one you meant: a wrong query still runs, only the numbers are wrong.
- "Including … with none": `LEFT JOIN`, count `COUNT(right_column)`, put right-table conditions in `ON`.
- `WHERE` filters rows before grouping, `HAVING` filters groups after aggregation.
- "Never had": `NOT EXISTS`; `NOT IN` that meets one NULL returns nothing.
- Don't wrap columns in functions (`DATE(col)`, `DATEDIFF`): write a range so an index can be used.

**Read on if:** you're about to review a report query an AI wrote, or you've seen a report silently missing people.
:::

::::sheet
### The order a SELECT runs
A SELECT runs in a **logical order** different from how it's written. That's why a SELECT alias can't be used in `WHERE`, but can in `ORDER BY`.

```mermaid
flowchart TD
  A["FROM / JOIN"] --> B["WHERE: filter rows"]
  B --> C["GROUP BY"]
  C --> D["HAVING: filter groups"]
  D --> E["SELECT"]
  E --> F["DISTINCT"]
  F --> G["ORDER BY"]
  G --> H["LIMIT"]
```

### Counting after a LEFT JOIN
When the task says "**including those with none**", use a LEFT JOIN and count a right-side column. Unmatched rows have NULLs on the right.

| Function | Counts | Publisher with no books |
| --- | --- | --- |
| `COUNT(*)` | rows | 1 (wrong) |
| `COUNT(b.book_id)` | non-NULL rows | 0 |
| `COUNT(DISTINCT col)` | distinct values | 0 |

### Filter the right table in ON
`WHERE` runs after the JOIN and drops NULL rows, so a right-table condition in `WHERE` turns a LEFT JOIN into an **INNER JOIN**.

```sql
SELECT e.name, COUNT(i.invoice_no)
FROM employee e
LEFT JOIN book_invoice i
  ON i.emp_id = e.emp_id
 AND i.date_out >= CURDATE()
 AND i.date_out < CURDATE() + INTERVAL 1 DAY
GROUP BY e.emp_id, e.name;
```

### Index-friendly conditions
Wrapping a column in a function (`DATE(col)`, `DATEDIFF`) makes the condition **non-sargable**: the DB computes the function per row instead of using the index.

- Wrong: `DATEDIFF(NOW(), due_date) > 7`
- Right: `due_date < CURDATE() - INTERVAL 7 DAY`
- "Has ever had one": `EXISTS`, no duplicate rows
- Check with `EXPLAIN`

### Normalising and denormalising
**Normalise** so each fact lives in one place, avoiding update anomalies. Denormalise deliberately for fast reads.

| Form | Example violation |
| --- | --- |
| 1NF | `phones = "0901,0902"` |
| 2NF | `course_title` in the enrolment table |
| 3NF | `dept_name` in the `employee` table |

### Remember
- `WHERE` filters rows before grouping, `HAVING` groups after.
- If it can go in `WHERE`, put it there: fewer rows to group.
- Top N keeping ties: `DENSE_RANK` or `RANK`.
- Denormalising means knowing who keeps the copy in sync.
### Interview points
- WHERE vs HAVING? → Rows before grouping, versus groups after aggregation.
- ROW_NUMBER, RANK, DENSE_RANK? → 1-2-3-4, 1-2-2-4, 1-2-2-3 on ties.
- `DATE(created_at) = CURDATE()` getting slower? → Non-sargable; rewrite as a range.
### Common mistakes
- `COUNT(*)` after a LEFT JOIN counts an unmatched row as 1.
- Filtering the right table in `WHERE`, so the result never shows 0.
- Using a SELECT alias in `WHERE`: it doesn't exist yet.
::::

## 1. The problem

An AI-written end-of-day report for a library: 12 staff worked, but the "invoices today" table has only 9 rows. In another report, a publisher with no books shows "1 book". Both queries run without errors.

## 2. Key idea

Unmatched rows after a `LEFT JOIN` carry **NULL** on the right side. `WHERE`, `COUNT` and `NOT IN` treat NULL by their own rules, and that's where the question changes meaning. Before writing, answer: what is one result row, which rows **must** stay even with no data, what am I counting.

| Trap | Symptom | Root cause |
| --- | --- | --- |
| Right-table condition in `WHERE` | people missing, never a 0 | `WHERE` runs after the JOIN and drops NULL rows |
| `COUNT(*)` after LEFT JOIN | empty group shows 1 | `COUNT(*)` counts the all-NULL row |
| `NOT IN (subquery)` with a NULL | empty result | `x <> NULL` is UNKNOWN |

| Tool | Use when | Don't use when |
| --- | --- | --- |
| `LEFT JOIN` + condition in `ON` | keep every left row, count 0 | filtering the left table (that's `WHERE`) |
| `NOT EXISTS` | "never had" | you need child-table columns |
| `NOT IN (subquery)` | the child column is `NOT NULL` | the child column can be NULL |
| `DENSE_RANK` | top N keeping ties | fixed number of slots, exactly N rows |

## 3. In SQL

```sql
-- Filter the right table in ON, count a right column, write dates as a range
SELECT e.emp_id, e.name, COUNT(i.invoice_no) AS invoices_today   -- no invoices: 0
FROM employee e
LEFT JOIN book_invoice i
       ON i.emp_id = e.emp_id
      AND i.date_out >= CURRENT_DATE
      AND i.date_out <  CURRENT_DATE + INTERVAL 1 DAY
GROUP BY e.emp_id, e.name;                                       -- 12 rows

-- "Never borrowed": NULL-safe
SELECT m.card_no, m.name
FROM member m
WHERE NOT EXISTS (SELECT 1 FROM book_invoice i WHERE i.card_no = m.card_no);
```

MySQL syntax; PostgreSQL writes `INTERVAL '1 day'`. Other languages: JPQL `LEFT JOIN … WHERE` or pandas `merge(how="left")` then filtering lose rows the same way.

## 4. Working with AI

**Hand to AI:** a draft from the task and DDL, sample data with edge cases (a publisher with no books, an invoice with NULL `card_no`), summarizing `EXPLAIN`.

**Check yourself in AI-written code:**

- [ ] "Including" in the task means a `LEFT JOIN`, and no right-table condition sits in `WHERE`.
- [ ] After a LEFT JOIN, count with `COUNT(right_column)`.
- [ ] No `NOT IN (SELECT …)` on a nullable column.
- [ ] No column in `WHERE` is wrapped in a function (**non-sargable**); `EXPLAIN` shows no full scan of a big table.

## 5. Exercises

### Exercise 1: Review "members who never borrowed"

The AI says "works on both MySQL and PostgreSQL". In production it returns 0 rows, though 300 cards never borrowed. `book_invoice.card_no` is nullable. Find the bug, give the smallest data that proves it, fix it.

```sql
SELECT m.card_no, m.name
FROM member m
WHERE m.card_no NOT IN (SELECT card_no FROM book_invoice);
```

::::deep[Solution 1]
**One** invoice with a NULL `card_no` is enough. `11 NOT IN (10, NULL)` is `11 <> 10 AND 11 <> NULL`, i.e. `TRUE AND UNKNOWN` = UNKNOWN, and `WHERE` keeps only TRUE. Every card drops out.

Data: two members (10, 11), one invoice for 10, one with NULL `card_no`. Expected card 11; actual empty.

Fix: `NOT EXISTS` (section 3), or add `WHERE card_no IS NOT NULL` to the subquery. If the business allows, make the column `NOT NULL`.
::::

### Exercise 2: Choose a "top 3 borrowers" query

The library gives gifts to the 3 members who borrowed most this month. The AI offers `ORDER BY total DESC LIMIT 3` and `DENSE_RANK() OVER (ORDER BY total DESC) <= 3`. Counts: 41, 38, 38, 38, 30. Pick one, give the reason and when the choice flips.

::::deep[Solution 2]
- `LIMIT 3` returns 3 people but picks 2 of the three 38s arbitrarily; two runs can differ.
- `DENSE_RANK() <= 3` returns all 5 (ranks 1, 2, 2, 2, 3).
- Exactly 3 gifts: keep `LIMIT 3` with a tie-break rule the business decides, e.g. `ORDER BY total DESC, first_borrow_at, card_no`. No rule means asking, not letting the database decide.
- A "top 3 score levels" honor board uses `DENSE_RANK`.
::::

### Exercise 3: Read an incident

The "overdue by more than 7 days" report ran in 40 ms at launch. A year later `book_invoice` has 8 million rows and the report takes 9 seconds. `EXPLAIN`: `type: ALL`, `rows: 8100000`. Condition: `WHERE i.return_date IS NULL AND DATEDIFF(NOW(), i.due_date) > 7`. Diagnose it, say what to do in 15 minutes, fix the root cause.

::::deep[Solution 3]
- **Diagnosis:** `DATEDIFF` wraps the column, making it non-sargable; an index on `due_date` can't be used.
- **15 minutes:** move the report to a read replica or cache the result hourly.
- **Root fix:** `i.return_date IS NULL AND i.due_date < CURRENT_DATE - INTERVAL 7 DAY`, a composite index `(return_date, due_date)`, and check `EXPLAIN` shows `type: range`.
::::

## Summary

- Right-table conditions of a LEFT JOIN go in `ON`, not `WHERE`.
- After a LEFT JOIN, count `COUNT(right_column)`.
- "Never": `NOT EXISTS`, not `NOT IN` on a nullable column.
- Don't wrap columns in functions in `WHERE`; write ranges, check `EXPLAIN`.
- Top N needs an explicit tie rule.

Further reading: [Database: tables and basic SQL](/en/posts/database).

## Useful phrases for interviews

- "Filters on the right-hand table go in the ON clause, otherwise the LEFT JOIN silently becomes an INNER JOIN."
- "I'd rewrite that predicate as a date range so it stays sargable and can use the index."
- "Joining down to the child table fans out the rows, so I count distinct ids or aggregate in a CTE first."
- "The requirement is ambiguous here, so I'd confirm which average they mean before writing the query."
- "WHERE filters rows before grouping, HAVING filters groups after aggregation."
- "I count the right-hand column, not star, so groups without matches come out as zero."
- "For top-N with ties I use DENSE_RANK instead of LIMIT, otherwise the cut-off is arbitrary."
- "I normalise by default and denormalise on purpose, once I know who keeps the copy in sync."
