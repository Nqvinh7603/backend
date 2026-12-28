---
title: "SQL practice: joins, GROUP BY and NULL traps on a library database"
description: "A library's end-of-day report is missing three members of staff, and nothing reported an error. We fix one SQL query step by step to see where a LEFT JOIN loses rows, why counting nothing gives 1, and why the same report takes 9 seconds a year later."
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
A `LEFT JOIN` keeps every row on the left, but one condition on the right-hand table in `WHERE` is enough to lose them. Move that condition into `ON`, count a column of the right-hand table, and leave the date column bare instead of wrapping it in a function. The numbers are then right and an index can be used.
:::

::::sheet
### Execution order of a SELECT statement
A SELECT doesn't run in the order it's written. `WHERE` runs before `SELECT`, so it can't use an alias, but `ORDER BY` runs later and can.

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

### COUNT(column) after a LEFT JOIN
When the task says "including those with none", use a `LEFT JOIN` and count a right-hand column. Unmatched rows have NULL there and aren't counted.

| Function | Counts | Publisher with no books |
| --- | --- | --- |
| `COUNT(*)` | rows | 1 (wrong) |
| `COUNT(b.book_id)` | non-NULL values | 0 |
| `COUNT(DISTINCT col)` | distinct values | 0 |

### Put right-hand table conditions in ON
`WHERE` runs after the JOIN and drops rows whose right side is NULL. A right-hand condition placed there turns a `LEFT JOIN` into an `INNER JOIN`.

```sql
SELECT e.name, COUNT(i.invoice_no)
FROM employee e
LEFT JOIN book_invoice i
  ON i.emp_id = e.emp_id
 AND i.date_out >= CURDATE()
 AND i.date_out < CURDATE() + INTERVAL 1 DAY
GROUP BY e.emp_id, e.name;
```

### WHERE conditions that can use an index
Wrapping a column in a function such as `DATE(col)` makes the condition **non-sargable**: the database computes the function for every row and can't use the index.

- Wrong: `DATEDIFF(NOW(), due_date) > 7`
- Right: `due_date < CURDATE() - INTERVAL 7 DAY`
- For "has ever had one", use `EXISTS` to avoid duplicate rows
- Check the result with `EXPLAIN`

### Normalization and denormalization
**Normalization** stores each fact once, so updates can't leave conflicting copies. **Denormalization** duplicates data for faster reads.

| Form | Example violation |
| --- | --- |
| 1NF | `phones = "0901,0902"` |
| 2NF | `course_title` in the enrolment table |
| 3NF | `dept_name` in the `employee` table |

### Remember
- `WHERE` filters rows before grouping, `HAVING` filters groups afterwards.
- Filter in `WHERE` when you can, so fewer rows are grouped.
- For a top N with ties, use `DENSE_RANK` or `RANK`.
- When you denormalize, decide what keeps the copies in sync.
### Interview points
- WHERE vs HAVING? → WHERE filters rows before grouping, HAVING filters groups.
- ROW_NUMBER, RANK, DENSE_RANK? → A tie for second gives 1-2-3-4, 1-2-2-4 and 1-2-2-3.
- Why does `DATE(created_at) = CURDATE()` get slower? → It can't use the index; rewrite it as a range.
### Common mistakes
- Using `COUNT(*)` after a LEFT JOIN, which counts an unmatched row as 1.
- Filtering the right-hand table in `WHERE`, so the result never shows 0.
- Using a SELECT alias in `WHERE`, where it doesn't exist yet.
::::

Twelve people worked at the library today. The end-of-day report has 9 rows. This is the SQL an AI wrote for it, on MySQL, with no error and no warning:

```sql
SELECT e.name, COUNT(*) AS invoices_today
FROM employee e
LEFT JOIN book_invoice i ON i.emp_id = e.emp_id
WHERE DATE(i.date_out) = CURRENT_DATE
GROUP BY e.emp_id, e.name;
```

Whoever wrote it knew to use a `LEFT JOIN` so that people without invoices would stay. Three of them are gone anyway.

## A WHERE condition drops rows from a LEFT JOIN

The database runs a statement in a different order from the one we write:

```mermaid
flowchart LR
  A["FROM / JOIN"] --> B["WHERE"] --> C["GROUP BY"] --> D["HAVING"] --> E["SELECT"] --> F["ORDER BY / LIMIT"]
```

The `LEFT JOIN` did its job: the three people without invoices are still there, with NULL in every `book_invoice` column. Then comes `WHERE`. Comparing NULL with today's date is neither true nor false, it is UNKNOWN, and `WHERE` keeps only the rows that are true. So one condition on the right-hand table in `WHERE` is enough to turn a `LEFT JOIN` into an ordinary join.

That condition belongs in `ON`. There it only decides which invoices get attached, and the employees stay as they are. A condition on the left-hand table, such as only the morning shift, still goes in `WHERE`. A condition on the count itself, like "who issued more than 20", has to wait until the groups exist, so it goes in `HAVING`.

## COUNT(*) after a LEFT JOIN counts people with no invoices as 1

With the condition moved, the report has all 12 rows, but those three people now have 1 invoice each. They still take up one row after the join even though its right side is empty, and `COUNT(*)` counts rows. Count a column of the right-hand table instead, `COUNT(i.invoice_no)`, and the NULL is skipped, giving 0. Reports of books per publisher often go wrong this way: a publisher who has just signed and has no books yet shows "1 book".

The corrected query:

```sql
SELECT e.emp_id, e.name, COUNT(i.invoice_no) AS invoices_today   -- no invoices: 0
FROM employee e
LEFT JOIN book_invoice i
       ON i.emp_id = e.emp_id
      AND i.date_out >= CURRENT_DATE
      AND i.date_out <  CURRENT_DATE + INTERVAL 1 DAY
GROUP BY e.emp_id, e.name;                                       -- 12 rows
```

PostgreSQL writes `INTERVAL '1 day'`. When I review a report query, I first look for the word "including" in the request. If it's there, the test data needs someone who has nothing yet, because on tidy data the wrong version and the right one give the same result.

## Wrapping a date column in a function stops index use

The corrected version has one more change: `DATE(i.date_out) = CURRENT_DATE` became a range from the start of today up to the start of tomorrow. The result is the same. The difference is whether the database can use an index.

The "overdue by more than 7 days" report shows how slow a query gets without the index. It ran in 40 ms at launch. A year later `book_invoice` has 8 million rows, the report takes 9 seconds, and `EXPLAIN` says `type: ALL`, `rows: 8100000`, meaning it reads the whole table. Its condition is:

```sql
WHERE i.return_date IS NULL AND DATEDIFF(NOW(), i.due_date) > 7
```

An index on `due_date` stores the values in the order of that column. Here the column is wrapped in a function, so the database has to compute `DATEDIFF` for every row before it knows which ones it needs. Move the arithmetic to the other side and the column stands alone:

```sql
WHERE i.return_date IS NULL AND i.due_date < CURRENT_DATE - INTERVAL 7 DAY
```

Add an index on `(return_date, due_date)` and look at `EXPLAIN` again; `type` should become `range`. A condition written so that an index can serve it is called sargable. If the report is choking the whole system right now, move it to a replica first and fix the SQL afterwards. How an index is laid out is covered in [the post on indexes and performance](https://steelreed.com/en/posts/database-phan-3/).

## Exercises

### Exercise 1: Find members who never borrowed with NOT IN

The AI wrote this and says it "works on both MySQL and PostgreSQL". It does run, but production returns 0 rows although 300 cards have never been used. The column `book_invoice.card_no` allows NULL. Where is the bug, what is the least data you need to reproduce it, and how do you fix it?

```sql
SELECT m.card_no, m.name
FROM member m
WHERE m.card_no NOT IN (SELECT card_no FROM book_invoice);
```

::::deep[Solution 1]
One invoice with a NULL `card_no` is all it takes. `11 NOT IN (10, NULL)` means `11 <> 10 AND 11 <> NULL`; the second half is UNKNOWN, so the whole expression is UNKNOWN and every card is dropped. To reproduce it, take two members, 10 and 11, one invoice for card 10 and one invoice with no card. You should see card 11, and you get nothing.

```sql
SELECT m.card_no, m.name
FROM member m
WHERE NOT EXISTS (SELECT 1 FROM book_invoice i WHERE i.card_no = m.card_no);
```

`NOT EXISTS` only asks whether a matching row is there, so a NULL can't spoil it. If every invoice must have a card, also make the column `NOT NULL`.
::::

### Exercise 2: Choose LIMIT or DENSE_RANK for a top 3 with ties

The library gives a gift to the 3 members who borrowed most this month. The top five have 41, 38, 38, 38 and 30 loans. The AI offers two ways: `ORDER BY total DESC LIMIT 3`, or everyone with `DENSE_RANK() OVER (ORDER BY total DESC) <= 3`. Which one do you choose?

::::deep[Solution 2]
`LIMIT 3` returns exactly 3 people, but two of the three with 38 loans are picked arbitrarily, and another run may pick others. `DENSE_RANK() <= 3` returns all 5, because their ranks are 1, 2, 2, 2, 3.

There are only 3 gifts, so I would use `LIMIT 3` with a rule for ties, for example whoever borrowed first ranks higher: `ORDER BY total DESC, first_borrow_at, card_no`. Ask the library for that rule, don't make one up. If it were an honor board for the three highest scores with no limit on people, `DENSE_RANK` would be the right one.
::::

## Useful phrases for interviews

- "Filters on the right-hand table go in the ON clause, otherwise the LEFT JOIN silently becomes an INNER JOIN."
- "I'd rewrite that predicate as a date range so it stays sargable and can use the index."
- "Joining down to the child table fans out the rows, so I count distinct ids or aggregate in a CTE first."
- "The requirement is ambiguous here, so I'd confirm which average they mean before writing the query."
- "WHERE filters rows before grouping, HAVING filters groups after aggregation."
- "I count the right-hand column, not star, so groups without matches come out as zero."
- "For top-N with ties I use DENSE_RANK instead of LIMIT, otherwise the cut-off is arbitrary."
- "I normalise by default and denormalise on purpose, once I know who keeps the copy in sync."
