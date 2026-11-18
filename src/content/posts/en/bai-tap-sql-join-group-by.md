---
title: "SQL practice: joins, GROUP BY and normalization in 15 library-database queries"
description: "A review of ERDs, join types, GROUP BY/HAVING, SELECT evaluation order and normalization, then 15 SQL exercises on a library database with the LEFT JOIN, COUNT and non-sargable traps."
date: 2026-11-17
area: database
level: mid
kind: practice
series: backend-fundamentals
tags: [left-join, group-by-having, window-functions, normalization, sargable]
---

> **Backend practice** series: [1. Requirements and data design](/en/posts/pet-project-thuc-hanh) · [2. APIs and overbooking](/en/posts/pet-project-api-va-trien-khai) · [3. Interview review](/en/posts/pet-project-thuc-hanh-phan-2) · [4. Recursion and sorting](/en/posts/bai-tap-de-quy-va-sap-xep) · **5. SQL exercises** · [6. SQL on the E-Learning database](/en/posts/bai-tap-sql-e-learning)

This post collects the database review from the practice sessions (ERDs, joins, GROUP BY/HAVING, evaluation order, normalization) and my solutions to 15 SQL questions on a library database. The 9 questions on the pet project's E-Learning database (ratings, lesson progress, locked accounts) are in [part 6](/en/posts/bai-tap-sql-e-learning). In several places the original answers are wrong (a LEFT JOIN silently turned into an INNER JOIN, a missing "not returned yet" condition, the wrong date column compared); I point out where and why. The full theory is in the [Databases](/en/posts/database) posts. How to use it: write each query yourself before comparing with the solution.

## 1. Database review

More in [Databases](/en/posts/database).

An **ERD** (Entity Relationship Diagram) describes data with **entities** (they become tables), **attributes** (columns, including the primary key) and **relationships** with their **cardinality**:

- **1–1**: a user has one profile. Implemented with a unique foreign key (or a shared primary key).
- **1–N**: a customer has many orders. Implemented with a foreign key on the "many" side.
- **N–M**: students and courses. Implemented with a junction table holding two foreign keys.

**Join types:**

```mermaid
flowchart LR
  I[INNER JOIN<br/>only rows that match in both tables]
  L[LEFT JOIN<br/>every left row + matching right rows, NULL when no match]
  R[RIGHT JOIN<br/>the mirror of LEFT]
  F[FULL OUTER JOIN<br/>everything from both sides - MySQL lacks it, emulate with LEFT UNION RIGHT]
  C[CROSS JOIN<br/>Cartesian product]
  S[SELF JOIN<br/>a table joined to itself]
```

**GROUP BY, HAVING and aggregate functions:** aggregate functions (`COUNT`, `SUM`, `AVG`, `MIN`, `MAX`) collapse many rows into one value. `GROUP BY` splits rows into groups so you aggregate per group. `WHERE` filters **rows before** grouping; `HAVING` filters **groups after** aggregation. Note that `COUNT(*)` counts rows while `COUNT(col)` skips NULLs, which decides the result of a LEFT JOIN.

**The logical order of a SELECT:**

```mermaid
flowchart LR
  A[FROM / JOIN] --> B[WHERE] --> C[GROUP BY] --> D[HAVING] --> E[SELECT<br/>expressions, aliases, window functions] --> F[DISTINCT] --> G[ORDER BY] --> H[LIMIT / OFFSET]
```

Consequences: you can't use a SELECT alias in WHERE (it doesn't exist yet), but you can in ORDER BY. MySQL relaxes the rules and allows aliases in HAVING, but PostgreSQL and standard SQL don't. This is the *logical* order; the optimiser may execute things differently as long as the result is the same.

**Normalisation:**

- **1NF**: every cell holds one atomic value, no repeating groups. Wrong: a `phones = "0901,0902"` column. Right: a `user_phone(user_id, phone)` table.
- **2NF**: 1NF, and every non-key column depends on the **whole** primary key (only relevant for composite keys). Wrong: `enrollment(student_id, course_id, course_title)`, where `course_title` depends only on `course_id`. Right: move `course_title` to `course`.
- **3NF**: 2NF, and no **transitive dependencies** (non-key columns depending on other non-key columns). Wrong: `employee(id, dept_id, dept_name)`, where `dept_name` depends on `dept_id`. Right: split out a `department` table.

:::tradeoff[Normalise or denormalise deliberately]{level=senior}
The senior view: normalise to avoid update anomalies; **denormalise deliberately** (pre-computed totals, price snapshots in orders, read models for reports) for fast reads, as long as you know who's responsible for keeping the copies in sync.
:::

## Exercises

### Exercise 1: SQL on a library database (15 questions)

The task uses a library database: books, publishers, members (library cards), employees and loan invoices. I renamed things to snake_case and **added a `return_date` column**: several questions ask about "not yet returned" and "returned on time", which can't be answered correctly without a return date.

```sql
publisher(pub_id PK, name, city)
book(book_id PK, title, pub_id FK, price, type)
member(card_no PK, name, address, phone)
employee(emp_id PK, name)
book_invoice(invoice_no PK, book_id FK, card_no FK, emp_id FK,
             date_out DATE, due_date DATE, return_date DATE NULL)  -- one invoice per book
```

**Q1. Books borrowed at least once, with their publisher.**

```sql
SELECT b.title, p.name AS publisher
FROM book b
JOIN publisher p ON p.pub_id = b.pub_id
WHERE EXISTS (SELECT 1 FROM book_invoice i WHERE i.book_id = b.book_id);
```

`EXISTS` stops at the first invoice and never produces duplicates; `JOIN ... DISTINCT title` would wrongly merge two different books that share a title.

**Q2. Number of books each publisher has published** (including publishers with none).

```sql
SELECT p.pub_id, p.name, COUNT(b.book_id) AS total_books
FROM publisher p
LEFT JOIN book b ON b.pub_id = p.pub_id
GROUP BY p.pub_id, p.name;
```

:::pitfall[COUNT(*) after a LEFT JOIN counts an unmatched row as 1]{level=mid}
When counting across a `LEFT JOIN` (say, books per publisher), use `COUNT(b.book_id)`, not `COUNT(*)`: a publisher with no books still produces one row (with NULLs on the right), and `COUNT(*)` would count it as 1.
:::

**Q3. Books priced above the average, with their publisher.**

```sql
SELECT b.title, p.name AS publisher, b.price
FROM book b
JOIN publisher p ON p.pub_id = b.pub_id
WHERE b.price > (SELECT AVG(price) FROM book);
```

**Q4. Every member and how many books they've borrowed** (including members who never borrowed).

```sql
SELECT m.card_no, m.name, COUNT(i.invoice_no) AS total_borrowed
FROM member m
LEFT JOIN book_invoice i ON i.card_no = m.card_no
GROUP BY m.card_no, m.name;
```

**Q5. The most and least expensive books, with their publisher** (all of them if several share the price).

```sql
SELECT title, publisher, price
FROM (
  SELECT b.title, p.name AS publisher, b.price,
         RANK() OVER (ORDER BY b.price DESC) AS r_desc,
         RANK() OVER (ORDER BY b.price ASC)  AS r_asc
  FROM book b JOIN publisher p ON p.pub_id = b.pub_id
) t
WHERE r_desc = 1 OR r_asc = 1;
```

:::tradeoff[Fetching the max and min rows: a window function or two subqueries]{level=mid}
To fetch the rows with the highest and lowest price (keeping ties), two subqueries, `price = (SELECT MAX(...)) OR price = (SELECT MIN(...))`, work; the window-function version with `RANK() OVER (ORDER BY price ...)` (MySQL 8+) scans the table only once.
:::

**Q6. Total number of books published by all publishers.** The original task phrases this almost exactly like Q2; I read it as *one grand total*:

```sql
SELECT COUNT(*) AS total_books FROM book WHERE pub_id IS NOT NULL;
```

**Q7. Books with at least one loan returned on time, with their publisher.**

```sql
SELECT b.title, p.name AS publisher
FROM book b
JOIN publisher p ON p.pub_id = b.pub_id
WHERE EXISTS (
  SELECT 1 FROM book_invoice i
  WHERE i.book_id = b.book_id
    AND i.return_date IS NOT NULL
    AND i.return_date <= i.due_date
);
```

Correction: the original answer compares `due_date >= date_out`, which is practically always true (the due date is always after the loan date), so it says nothing about lateness. "On time" means comparing the **actual return date** with the due date.

**Q8. Members who have borrowed books, with their count, in descending order.**

```sql
SELECT m.*, COUNT(*) AS total_borrowed
FROM member m
JOIN book_invoice i ON i.card_no = m.card_no
GROUP BY m.card_no
ORDER BY total_borrowed DESC;
```

Correction: the original uses a `LEFT JOIN` (which includes members who never borrowed, contrary to the task) and has no `ORDER BY`. `SELECT m.*` with `GROUP BY m.card_no` is valid in MySQL because the columns are functionally dependent on the primary key.

**Q9. Publishers with at least two books.**

```sql
SELECT p.pub_id, p.name, COUNT(*) AS total_books
FROM publisher p
JOIN book b ON b.pub_id = p.pub_id
GROUP BY p.pub_id, p.name
HAVING COUNT(*) >= 2;
```

**Q10. Members who borrowed "crime story" books at least twice.**

```sql
SELECT m.card_no, m.name, COUNT(*) AS crime_borrowed
FROM member m
JOIN book_invoice i ON i.card_no = m.card_no
JOIN book b         ON b.book_id = i.book_id
WHERE b.type = 'crime story'
GROUP BY m.card_no, m.name
HAVING COUNT(*) >= 2;
```

The original uses a `LEFT JOIN` and then filters `WHERE b.type = ...`. A condition on the right-hand table turns the LEFT JOIN into an INNER JOIN anyway, so write the INNER JOIN to make the intent clear. Also, `HAVING alias >= 2` only works in MySQL; `HAVING COUNT(*) >= 2` works everywhere.

**Q11. Books currently on loan and not returned, their loan date and days overdue.**

```sql
SELECT b.title, i.date_out, i.due_date,
       GREATEST(DATEDIFF(CURRENT_DATE, i.due_date), 0) AS days_overdue
FROM book_invoice i
JOIN book b ON b.book_id = i.book_id
WHERE i.return_date IS NULL;
```

Correction: the original only filters `due_date < NOW()` and never checks that the book is **unreturned**, so books returned long ago still show up as "overdue". `GREATEST(..., 0)` makes books that aren't due yet show 0 instead of a negative number.

**Q12. Unreturned books more than 7 days overdue, with their publisher.**

```sql
SELECT b.title, p.name AS publisher, DATEDIFF(CURRENT_DATE, i.due_date) AS days_overdue
FROM book_invoice i
JOIN book b      ON b.book_id = i.book_id
JOIN publisher p ON p.pub_id = b.pub_id
WHERE i.return_date IS NULL
  AND i.due_date < CURRENT_DATE - INTERVAL 7 DAY;
```

:::pitfall[Wrapping a column in a function makes the predicate non-sargable]{level=mid}
Writing the condition as `due_date < (a constant)` instead of `DATEDIFF(NOW(), due_date) > 7` lets MySQL use an index on `due_date` (wrapping the column in a function makes it *non-sargable*).
:::

**Q13. How many invoices each employee created today** (including employees with none).

```sql
SELECT e.emp_id, e.name, COUNT(i.invoice_no) AS invoices_today
FROM employee e
LEFT JOIN book_invoice i
       ON i.emp_id = e.emp_id
      AND i.date_out >= CURRENT_DATE
      AND i.date_out <  CURRENT_DATE + INTERVAL 1 DAY
GROUP BY e.emp_id, e.name;
```

:::pitfall[A WHERE condition on the right-hand table turns a LEFT JOIN into an INNER JOIN]{level=mid}
The classic LEFT JOIN trap: putting a condition on the right-hand table (say, the invoice date) in `WHERE` removes the left-hand rows with no match (their right-hand columns are NULL), so the result can never contain a 0. Conditions on the right-hand table belong in `ON`. Using the range `[today, tomorrow)` instead of `DATE(date_out) = CURDATE()` keeps the index usable (and is correct even if `date_out` is a DATETIME).
:::

**Q14. Books from Hanoi publishers that have been borrowed, with their loan count.**

```sql
SELECT b.book_id, b.title, COUNT(*) AS times_borrowed
FROM book b
JOIN publisher p    ON p.pub_id = b.pub_id
JOIN book_invoice i ON i.book_id = b.book_id
WHERE p.city = 'Hanoi'
GROUP BY b.book_id, b.title;
```

**Q15. Books from Hanoi publishers priced below the average.**

```sql
SELECT b.title, b.price
FROM book b
JOIN publisher p ON p.pub_id = b.pub_id
WHERE p.city = 'Hanoi'
  AND b.price < (SELECT AVG(price) FROM book);
```

The task is ambiguous: the average of *all* books, or of *Hanoi* books? I took it literally (all books). If it means Hanoi books, the subquery must also filter on `city = 'Hanoi'`. At work, ask about ambiguities like this instead of guessing.

## Interview questions

### Junior

:::interview[WHERE vs HAVING?]{level=junior}

WHERE filters individual rows before GROUP BY and can't use aggregate functions. HAVING filters groups after aggregation, so it can use `COUNT(*) >= 2`. If a filter can go in WHERE, put it there: fewer rows to group.
:::

:::interview[How do INNER JOIN and LEFT JOIN differ? Give an example that needs a LEFT JOIN.]{level=junior}
INNER JOIN keeps only the row pairs that match the condition in both tables. LEFT JOIN keeps every row of the left table, filling the right-hand columns with NULL when there's no match. You need a LEFT JOIN when the result must include entities that "have nothing": every publisher with its book count, including publishers with no books (count with `COUNT(b.book_id)` to get 0).
:::

### Mid

:::interview[Why does putting a right-table condition in WHERE break a LEFT JOIN?]{level=mid}

A LEFT JOIN keeps unmatched left rows by filling the right side with NULLs. WHERE runs after the join, and a condition such as `i.date_out = today` evaluates to unknown for NULL, so the row is dropped and the LEFT JOIN becomes an INNER JOIN. To keep unmatched rows (so they count as 0), put the condition in the ON clause.
:::

:::interview[How do COUNT(*), COUNT(col) and COUNT(DISTINCT col) differ?]{level=mid}
`COUNT(*)` counts rows, even rows full of NULLs. `COUNT(col)` only counts rows where `col` isn't NULL, so after a LEFT JOIN, `COUNT(right_column)` gives 0 for an unmatched row while `COUNT(*)` gives 1. `COUNT(DISTINCT col)` counts distinct values, which is how you counter fan-out when joining down to a child table (counting chapters after joining down to lessons). Performance-wise, InnoDB keeps no stored row count, so `COUNT(*)` on a big table still scans an index.
:::

:::interview[How do ROW_NUMBER, RANK and DENSE_RANK differ?]{level=mid}
All three are window functions that number rows by the `ORDER BY` inside `OVER`. For scores 10, 9, 9, 8: `ROW_NUMBER` gives 1, 2, 3, 4 (always distinct; which of two equal rows comes first is undefined without a tie-breaker); `RANK` gives 1, 2, 2, 4 (ties, then a gap); `DENSE_RANK` gives 1, 2, 2, 3 (ties, no gap). "Top 5 including ties" uses `DENSE_RANK` or `RANK` depending on the reading; "exactly one latest row per group" uses `ROW_NUMBER() OVER (PARTITION BY ...)`.
:::

### Senior

:::interview[When would you deliberately denormalise data?]{level=senior}

When an important read has to join many tables or re-aggregate constantly (course progress, comment counts, order totals), or when data must be frozen at a point in time (prices in an order, the shipping address). The conditions: you know the source of truth, you have a sync mechanism (same transaction, events, a reconciliation job), and the extra write cost or lag is acceptable.
:::

:::interview[A report query using DATE(created_at) = CURDATE() keeps getting slower. Why, and how do you fix it?]{level=senior}

Wrapping the column in a function makes the predicate non-sargable: MySQL can't use the B-tree index on `created_at` and has to scan everything, which gets slower as the table grows. Rewrite it as a range, `created_at >= CURDATE() AND created_at < CURDATE() + INTERVAL 1 DAY`, and confirm with `EXPLAIN`. A functional index (MySQL 8.0.13+) or an indexed generated column also works, but rewriting the condition is the simplest fix.
:::

## Useful phrases for interviews

- "Filters on the right-hand table go in the ON clause, otherwise the LEFT JOIN silently becomes an INNER JOIN."
- "I'd rewrite that predicate as a date range so it stays sargable and can use the index."
- "Joining down to the child table fans out the rows, so I count distinct ids or aggregate in a CTE first."
- "The requirement is ambiguous here, so I'd confirm which average they mean before writing the query."
- "WHERE filters rows before grouping, HAVING filters groups after aggregation."
- "I count the right-hand column, not star, so groups without matches come out as zero."
- "For top-N with ties I use DENSE_RANK instead of LIMIT, otherwise the cut-off is arbitrary."
- "I normalise by default and denormalise on purpose, once I know who keeps the copy in sync."

---

*Notes based on the Fundamentals of Backend course (Ronin Engineer), rewritten in my own words.*
