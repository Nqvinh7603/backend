---
title: "SQL practice: joins, GROUP BY and normalization in 15 library-database queries"
description: "Why a SQL query runs without errors and still gives wrong numbers: a LEFT JOIN that became an INNER JOIN, COUNT(*) counting empty rows, NOT IN meeting a NULL, a predicate that can't use an index. How to review AI-written queries on a library database, plus 15 hands-on questions."
date: 2026-11-17
area: database
level: mid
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
- "Including those with none": `LEFT JOIN`, count `COUNT(right_column)`, and put right-table conditions in `ON`.
- `WHERE` filters rows before grouping, `HAVING` filters groups after; SELECT aliases don't exist in `WHERE` yet.
- "Never had one": `NOT EXISTS`; `NOT IN` returns nothing once it meets a single NULL.
- Don't wrap a column in a function (`DATE(col)`, `DATEDIFF`): write a range so the index works, and check with `EXPLAIN`.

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

## 1. The real problem

An AI writes the library's end-of-day report: 12 employees are on shift, but the "invoices today" table has only 9 rows. In another report, a publisher that just signed and has no books yet shows "1 book". Both queries run without errors.

## 2. Why the numbers are wrong while the query runs

**Key idea:** an unmatched row after a `LEFT JOIN` carries NULLs on the right; `WHERE`, `COUNT` and `NOT IN` each treat NULL by their own rules, and that is where your question changes meaning.

`WHERE` runs **after** the join, so it also drops the NULL rows the LEFT JOIN just kept.

```mermaid
flowchart LR
  E["12 employees"] --> J["LEFT JOIN all invoices"]
  J --> W["WHERE date_out = today: drops anyone with no invoice today"]
  W --> R["9 rows left"]
```

It isn't specific to MySQL or PostgreSQL: a JPQL `LEFT JOIN ... WHERE`, or a pandas `merge(how="left")` followed by a filter, loses rows the same way.

| Trap | Symptom | Root cause |
| --- | --- | --- |
| Right-table condition in `WHERE` | people missing, never a 0 | `WHERE` runs after the join and drops NULLs |
| `COUNT(*)` after a LEFT JOIN | an empty group shows 1 | `COUNT(*)` counts rows, even an all-NULL one |
| `NOT IN (subquery)` with a NULL | an empty result | `x <> NULL` is UNKNOWN, not TRUE |
| `DATEDIFF(NOW(), col) > 7` | slower as data grows | **non-sargable**: the function runs on every row, no index lookup |

## 3. Mental model

**Key idea:** before writing, answer three questions: what is one result row, which rows **must** stay even with no data, and what am I counting.

- "Per employee" means `FROM employee`, `GROUP BY e.emp_id`.
- "Including" means that table sits on the left of a LEFT JOIN, and right-table conditions go in `ON`.
- Count a right-hand column (`COUNT(i.invoice_no)`), not rows.

| Tool | Use when | Don't use when |
| --- | --- | --- |
| `INNER JOIN` | you only need matching rows | the task says "including those with none" |
| `LEFT JOIN` + conditions in `ON` | keep every left row and count 0 | filtering the left table (that belongs in `WHERE`) |
| `EXISTS` / `NOT EXISTS` | "has ever" / "has never" | you need columns from the child table |
| `NOT IN (subquery)` | a constant list, or a `NOT NULL` child column | the child column can be NULL |
| `RANK` / `DENSE_RANK` | top N keeping ties | there's a fixed number of slots and you need exactly N rows |

## 4. In SQL: MySQL and PostgreSQL

**Key idea:** the three patterns below fix most wrong reports on the library database (MySQL syntax; PostgreSQL writes `INTERVAL '1 day'`; [theory in Databases](/en/posts/database)).

```sql
-- Keep empty groups: LEFT JOIN, count a right-hand column
SELECT p.pub_id, p.name, COUNT(b.book_id) AS total_books
FROM publisher p
LEFT JOIN book b ON b.pub_id = p.pub_id
GROUP BY p.pub_id, p.name;

-- Filter the right table in ON, write the date as a range [today, tomorrow)
SELECT e.emp_id, e.name, COUNT(i.invoice_no) AS invoices_today
FROM employee e
LEFT JOIN book_invoice i
       ON i.emp_id = e.emp_id
      AND i.date_out >= CURRENT_DATE
      AND i.date_out <  CURRENT_DATE + INTERVAL 1 DAY
GROUP BY e.emp_id, e.name;

-- "Never borrowed": NOT EXISTS is safe with NULLs
SELECT m.card_no, m.name
FROM member m
WHERE NOT EXISTS (SELECT 1 FROM book_invoice i WHERE i.card_no = m.card_no);
```

Run on SQLite with sample data: an empty publisher gets `COUNT(*)` = 1 and `COUNT(b.book_id)` = 0; `NOT IN` meeting one NULL `card_no` returns 0 rows.

::::deep[Review: ERDs, join types, GROUP BY, evaluation order and normalization]
**Key idea:** the ERD decides what you join through, the join type which rows survive, the logical order why `WHERE` differs from `HAVING` ([Databases](/en/posts/database)).

An **ERD** (Entity Relationship Diagram) has **entities** (tables), **attributes** (columns, including the primary key) and **relationships**. Each relationship has a **cardinality** (how many rows on one side match one on the other):

| Cardinality | Example | Implementation |
| --- | --- | --- |
| 1–1 | a user has one profile | a unique foreign key (or a shared primary key) |
| 1–N | a customer has many orders | a foreign key on the "many" side |
| N–M | students and courses | a junction table holding two foreign keys |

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

**GROUP BY, HAVING and aggregate functions:**

| Piece | What it does |
| --- | --- |
| `COUNT`, `SUM`, `AVG`, `MIN`, `MAX` | Collapse many rows into one value |
| `GROUP BY` | Splits rows into groups to aggregate |
| `WHERE` / `HAVING` | Filters **rows before** grouping / **groups after** aggregation |
| `COUNT(*)` / `COUNT(col)` | Counts rows / skips NULLs: decides a LEFT JOIN's result |

**The logical order of a SELECT:**

```mermaid
flowchart LR
  A[FROM / JOIN] --> B[WHERE] --> C[GROUP BY] --> D[HAVING] --> E[SELECT<br/>expressions, aliases, window functions] --> F[DISTINCT] --> G[ORDER BY] --> H[LIMIT / OFFSET]
```

Consequences:

- A SELECT alias can't be used in WHERE (it doesn't exist yet), but can in ORDER BY.
- MySQL allows aliases in HAVING; PostgreSQL and standard SQL don't.
- This is the *logical* order; the optimiser may run it differently if the result is the same.

**Normalisation** (splitting tables so every fact is stored in one place):

| Form | Requirement | Wrong | Right |
| --- | --- | --- | --- |
| **1NF** | every cell holds one atomic value, no repeating groups | a `phones = "0901,0902"` column | a `user_phone(user_id, phone)` table |
| **2NF** | 1NF, and every non-key column depends on the **whole** primary key (only relevant for composite keys) | `enrollment(student_id, course_id, course_title)`: `course_title` depends only on `course_id` | move `course_title` to `course` |
| **3NF** | 2NF, and no **transitive dependencies** (non-key columns depending on other non-key columns) | `employee(id, dept_id, dept_name)`: `dept_name` depends on `dept_id` | split out a `department` table |

:::tradeoff[Normalise or denormalise deliberately]{level=senior}
Normalise to avoid update anomalies. **Denormalise deliberately** (pre-computed totals, price snapshots in orders, read models for reports) for fast reads, as long as you know who keeps the copies in sync.
:::
::::

::::deep[Where MySQL and PostgreSQL differ]
| Topic | MySQL 8.4 | PostgreSQL |
| --- | --- | --- |
| SELECT alias in `HAVING` | allowed (a MySQL extension) | not allowed; repeat the expression |
| Alias in `WHERE` | no | no |
| Ungrouped column in SELECT | `ONLY_FULL_GROUP_BY` is on by default; accepted if functionally dependent on the grouped columns (primary key or unique `NOT NULL`) | accepted if that table's primary key is in `GROUP BY` |
| `FULL OUTER JOIN` | not available; emulate with LEFT `UNION` RIGHT | available |
| Date arithmetic | `CURRENT_DATE - INTERVAL 7 DAY`, `DATEDIFF(a, b)` | `CURRENT_DATE - 7` or `- INTERVAL '7 days'`; no `DATEDIFF` |
| `int / int` | a decimal (`3/5` = `0.60`) | integer division, truncated (`5/2` = `2`) |

Window functions (`RANK`, `DENSE_RANK`, `ROW_NUMBER`) arrived in MySQL 8.0; PostgreSQL has had them for a long time.
::::

## 5. Working with AI

**Key idea:** an AI writes syntactically correct SQL fast; it goes wrong on meaning: which rows must stay, where NULLs go, and whether the column can use an index.

**Hand to the AI:** a first draft from the task and the DDL, sample data with edge cases (a publisher with no books, an invoice with a NULL `card_no`), and a summary of a long `EXPLAIN`.

**Check yourself in AI-written code:**

- [ ] If the task says "including", there's a `LEFT JOIN`, and no right-table condition sits in `WHERE`.
- [ ] After a LEFT JOIN, the count is `COUNT(right_column)`, not `COUNT(*)`.
- [ ] No `NOT IN (SELECT …)` on a nullable column; use `NOT EXISTS`.
- [ ] No column in `WHERE` is wrapped in a function (`DATE()`, `DATEDIFF`, `LOWER`); `EXPLAIN` shows no full scan on a big table.
- [ ] `GROUP BY` includes the primary key, not just a name (two people can share one).
- [ ] Top N has a tie rule: a tiebreaker in `ORDER BY`, or `DENSE_RANK`.

**Sample prompt:**

```text
Here is the library database DDL (MySQL 8.4) and the report spec.
Write the SQL, then before giving me the result:
1. State what one result row is and which rows must appear even with no data.
2. For each LEFT JOIN, list the conditions in ON and in WHERE, and say why.
3. Point out every place a NULL can change the result (COUNT, NOT IN, AVG).
4. Generate 10 sample rows with edge cases and the expected result worked out by hand.
5. Give the expected EXPLAIN; if book_invoice is fully scanned, propose an index.
```

## 6. Exercises for the AI era

**Key idea:** read AI-written SQL to find the question it really answers.

### Exercise 1: Review the "members who never borrowed" query

An AI writes the query below and says it "runs on both MySQL and PostgreSQL". In production it returns 0 rows, although 300 cards have never borrowed. `book_invoice.card_no` is nullable (reading in the library needs no card). Find the bug, give the smallest data set that proves it, and fix it.

```sql
SELECT m.card_no, m.name
FROM member m
WHERE m.card_no NOT IN (SELECT card_no FROM book_invoice);
```

::::deep[Solution to Exercise 1]
One invoice with a NULL `card_no` is enough. For card 11, which never borrowed, `11 NOT IN (10, NULL)` is `11 <> 10 AND 11 <> NULL`, that is `TRUE AND UNKNOWN` = UNKNOWN, and `WHERE` keeps only TRUE rows. Every card drops out.

Proof data: two members (10, 11), one invoice for 10 and one invoice with a NULL `card_no`. Expected: card 11; actual: nothing.

Fix: use `NOT EXISTS` (the pattern in section 4), or add `WHERE card_no IS NOT NULL` to the subquery. `NOT EXISTS` also lets the optimizer pick an anti-join. Adding a `NOT NULL` constraint, where the business allows it, removes this whole class of bug.
::::

### Exercise 2: Choose between two "top 3 borrowers" queries

The library gives gifts to the 3 members who borrowed most this month. The AI offers `ORDER BY total DESC LIMIT 3` and `DENSE_RANK() OVER (ORDER BY total DESC) <= 3`. This month's counts: 41, 38, 38, 38, 30. Pick one, explain why, and say when the choice changes.

::::deep[Solution to Exercise 2]
- `LIMIT 3` returns exactly 3 people, but picks 2 of the three 38s arbitrarily. Two runs can return two different lists.
- `DENSE_RANK() <= 3` returns all 5 (ranks 1, 2, 2, 2, 3). `RANK() <= 3` returns 4 (ranks 1, 2, 2, 2).
- With exactly 3 gifts: keep `LIMIT 3` but add a tiebreak rule the business agrees on, such as `ORDER BY total DESC, first_borrow_at ASC, card_no`. With no rule, ask; don't let the database choose for you.
- The choice changes when the task is "everyone in the top 3 scores", such as a hall of fame: use `DENSE_RANK`.
::::

### Exercise 3: Read an incident

The "more than 7 days overdue" report took 40 ms at launch. A year later `book_invoice` has 8 million rows, the report takes 9 seconds, and the checkout screen slows down with it. `EXPLAIN` shows `type: ALL`, `rows: 8100000`. The condition is `WHERE i.return_date IS NULL AND DATEDIFF(NOW(), i.due_date) > 7`. Diagnose it, say what you do in the next 15 minutes, and fix the root cause.

::::deep[Solution to Exercise 3]
- **Diagnosis:** `DATEDIFF(NOW(), due_date)` wraps the column in a function, so the predicate is non-sargable; even with an index on `due_date`, MySQL computes the function on 8 million rows.
- **15 minutes:** move the report to a read replica, or cache its result hourly, to take load off the primary.
- **Root fix:** rewrite it as `i.return_date IS NULL AND i.due_date < CURRENT_DATE - INTERVAL 7 DAY`, add a composite index `(return_date, due_date)`, and check that `EXPLAIN` now shows `type: range` with a small `rows`. Add an `EXPLAIN` step for new queries to the review checklist (section 5).
::::

### Hands-on: 15 questions on the library database

A set of 15 syntax drills: write them yourself or have an AI write them, then review with the checklist in section 5.

::::deep[The library database and Q1–Q5]
A library database: books, publishers, members (library cards), employees, loan invoices. Names are snake_case and I **added a `return_date` column**, since the questions ask about "not yet returned" and "returned on time".

```sql
publisher(pub_id PK, name, city)
book(book_id PK, title, pub_id FK, price, type)
member(card_no PK, name, address, phone)

employee(emp_id PK, name)
book_invoice(invoice_no PK, book_id FK, card_no FK, emp_id FK,
             date_out DATE, due_date DATE, return_date DATE NULL)  -- one invoice per book
```

**Q1. Books borrowed at least once, with their publisher.**

*Solution to Q1: EXISTS instead of JOIN + DISTINCT*
```sql
SELECT b.title, p.name AS publisher
FROM book b
JOIN publisher p ON p.pub_id = b.pub_id
WHERE EXISTS (SELECT 1 FROM book_invoice i WHERE i.book_id = b.book_id);
```

`EXISTS` stops at the first invoice and never produces duplicates. `JOIN ... DISTINCT title` would wrongly merge two different books that share a title.

**Q2. Number of books each publisher has published** (including publishers with none).

*Solution to Q2: LEFT JOIN and COUNT(b.book_id)*
```sql
SELECT p.pub_id, p.name, COUNT(b.book_id) AS total_books
FROM publisher p
LEFT JOIN book b ON b.pub_id = p.pub_id
GROUP BY p.pub_id, p.name;
```

:::pitfall[COUNT(*) after a LEFT JOIN counts an unmatched row as 1]{level=mid}
Counting across a `LEFT JOIN`, use `COUNT(b.book_id)`, not `COUNT(*)`. A publisher with no books still produces one row (NULLs on the right), so `COUNT(*)` gives 1.
:::

**Q3. Books priced above the average, with their publisher.**

*Solution to Q3: a subquery for AVG*
```sql
SELECT b.title, p.name AS publisher, b.price
FROM book b
JOIN publisher p ON p.pub_id = b.pub_id
WHERE b.price > (SELECT AVG(price) FROM book);
```

**Q4. Every member and how many books they've borrowed** (including members who never borrowed).

*Solution to Q4: LEFT JOIN and COUNT(i.invoice_no)*
```sql
SELECT m.card_no, m.name, COUNT(i.invoice_no) AS total_borrowed
FROM member m
LEFT JOIN book_invoice i ON i.card_no = m.card_no
GROUP BY m.card_no, m.name;
```

**Q5. The most and least expensive books, with their publisher** (all of them if several share the price).

*Solution to Q5: RANK() in both directions*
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

`RANK()` is a window function: it computes over a "window" of related rows without collapsing them the way `GROUP BY` does.

:::tradeoff[Fetching the max and min rows: a window function or two subqueries]{level=mid}
To fetch the rows with the highest and lowest price (keeping ties), two subqueries, `price = (SELECT MAX(...)) OR price = (SELECT MIN(...))`, also work. The window-function version with `RANK() OVER (ORDER BY price ...)` (MySQL 8+) scans the table only once.
:::
::::

::::deep[Q6–Q10]
**Q6. Total number of books published by all publishers.**

*Solution to Q6: one grand total*
The task phrases this almost exactly like Q2; I read it as *one grand total*:

```sql
SELECT COUNT(*) AS total_books FROM book WHERE pub_id IS NOT NULL;
```

**Q7. Books with at least one loan returned on time, with their publisher.**

*Solution to Q7: compare return_date with due_date*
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

Common trap: comparing `due_date >= date_out`. That is practically always true (the due date is always after the loan date), so it says nothing about lateness. "On time" means comparing the **actual return date** with the due date.

**Q8. Members who have borrowed books, with their count, in descending order.**

*Solution to Q8: INNER JOIN and ORDER BY*
```sql
SELECT m.*, COUNT(*) AS total_borrowed
FROM member m
JOIN book_invoice i ON i.card_no = m.card_no
GROUP BY m.card_no
ORDER BY total_borrowed DESC;
```

Common trap: using a `LEFT JOIN` (which includes members who never borrowed, contrary to the task) and leaving out `ORDER BY`.

`SELECT m.*` with `GROUP BY m.card_no` is valid in MySQL because the columns are functionally dependent on the primary key (knowing the key gives exactly one value for each column).

**Q9. Publishers with at least two books.**

*Solution to Q9: HAVING COUNT(*) >= 2*
```sql
SELECT p.pub_id, p.name, COUNT(*) AS total_books
FROM publisher p
JOIN book b ON b.pub_id = p.pub_id
GROUP BY p.pub_id, p.name
HAVING COUNT(*) >= 2;
```

**Q10. Members who borrowed "crime story" books at least twice.**

*Solution to Q10: INNER JOIN, WHERE, then HAVING*
```sql
SELECT m.card_no, m.name, COUNT(*) AS crime_borrowed
FROM member m
JOIN book_invoice i ON i.card_no = m.card_no
JOIN book b         ON b.book_id = i.book_id
WHERE b.type = 'crime story'
GROUP BY m.card_no, m.name
HAVING COUNT(*) >= 2;
```

A common answer uses a `LEFT JOIN` and then filters `WHERE b.type = ...`. A condition on the right-hand table turns the LEFT JOIN into an INNER JOIN anyway, so write the INNER JOIN to make the intent clear.

`HAVING alias >= 2` only works in MySQL; `HAVING COUNT(*) >= 2` works everywhere.
::::

::::deep[Q11–Q15: overdue loans, non-sargable predicates, a date-filtered LEFT JOIN, an ambiguous task]
**Q11. Books currently on loan and not returned, their loan date and days overdue.**

*Solution to Q11: return_date IS NULL and GREATEST*
```sql
SELECT b.title, i.date_out, i.due_date,
       GREATEST(DATEDIFF(CURRENT_DATE, i.due_date), 0) AS days_overdue
FROM book_invoice i
JOIN book b ON b.book_id = i.book_id
WHERE i.return_date IS NULL;
```

Common trap: filtering only on `due_date < NOW()` without checking that the book is **unreturned**, so books returned long ago still show up as "overdue". `GREATEST(..., 0)` makes books that aren't due yet show 0 instead of a negative number.

**Q12. Unreturned books more than 7 days overdue, with their publisher.**

*Solution to Q12: compare due_date with a constant*
```sql
SELECT b.title, p.name AS publisher, DATEDIFF(CURRENT_DATE, i.due_date) AS days_overdue
FROM book_invoice i
JOIN book b      ON b.book_id = i.book_id
JOIN publisher p ON p.pub_id = b.pub_id
WHERE i.return_date IS NULL
  AND i.due_date < CURRENT_DATE - INTERVAL 7 DAY;
```

:::pitfall[Wrapping a column in a function makes the predicate non-sargable]{level=mid}
Write `due_date < (a constant)` instead of `DATEDIFF(NOW(), due_date) > 7` so MySQL can use an index on `due_date`. Wrapping the column is *non-sargable*: the database evaluates the function on every row.
:::

**Q13. How many invoices each employee created today** (including employees with none).

*Solution to Q13: the date condition goes in ON*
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
Filtering the right-hand table (say, the invoice date) in `WHERE` removes left-hand rows with no match (right side NULL), so the result never contains a 0. That condition belongs in `ON`.

Using the range `[today, tomorrow)` instead of `DATE(date_out) = CURDATE()` keeps the index usable (and is correct even if `date_out` is a DATETIME).
:::

**Q14. Books from Hanoi publishers that have been borrowed, with their loan count.**

*Solution to Q14: join three tables, then GROUP BY*
```sql
SELECT b.book_id, b.title, COUNT(*) AS times_borrowed
FROM book b
JOIN publisher p    ON p.pub_id = b.pub_id
JOIN book_invoice i ON i.book_id = b.book_id
WHERE p.city = 'Hanoi'
GROUP BY b.book_id, b.title;
```

**Q15. Books from Hanoi publishers priced below the average.**

*Solution to Q15: the task is ambiguous about "the average"*
```sql
SELECT b.title, b.price
FROM book b
JOIN publisher p ON p.pub_id = b.pub_id
WHERE p.city = 'Hanoi'
  AND b.price < (SELECT AVG(price) FROM book);
```

The task is ambiguous: the average of *all* books, or of *Hanoi* books? I took it literally (all books). If it means Hanoi books, the subquery must also filter on `city = 'Hanoi'`. At work, ask about ambiguities like this instead of guessing.
::::

## Remember

- [ ] Logical order: FROM → WHERE → GROUP BY → HAVING → SELECT → ORDER BY; aliases don't exist in `WHERE` yet.
- [ ] To keep unmatched rows, right-table conditions go in `ON`.
- [ ] `COUNT(*)` counts rows, `COUNT(col)` skips NULLs, `COUNT(DISTINCT col)` counts distinct values.
- [ ] Don't wrap columns in functions; write a range and check with `EXPLAIN`.
- [ ] "Has ever had one": `EXISTS` instead of `JOIN ... DISTINCT`; "never": `NOT EXISTS` instead of `NOT IN`.
- [ ] Top N and highest/lowest: know when to keep ties (`RANK`) and when you need a tiebreak rule.
- [ ] Review AI-written SQL with the checklist in section 5, and ask for edge-case sample data as evidence.

References (checked November 2026): [MySQL 8.4: GROUP BY and ONLY_FULL_GROUP_BY](https://dev.mysql.com/doc/refman/8.4/en/group-by-handling.html), [MySQL 8.4: arithmetic operators](https://dev.mysql.com/doc/refman/8.4/en/arithmetic-functions.html), [PostgreSQL: SELECT (GROUP BY, aliases)](https://www.postgresql.org/docs/current/sql-select.html), [PostgreSQL: NOT IN and NULL](https://www.postgresql.org/docs/current/functions-subquery.html), [PostgreSQL: arithmetic operators](https://www.postgresql.org/docs/current/functions-math.html).

## Useful phrases for interviews

- "Filters on the right-hand table go in the ON clause, otherwise the LEFT JOIN silently becomes an INNER JOIN."
- "I'd rewrite that predicate as a date range so it stays sargable and can use the index."
- "Joining down to the child table fans out the rows, so I count distinct ids or aggregate in a CTE first."
- "The requirement is ambiguous here, so I'd confirm which average they mean before writing the query."
- "WHERE filters rows before grouping, HAVING filters groups after aggregation."
- "I count the right-hand column, not star, so groups without matches come out as zero."
- "For top-N with ties I use DENSE_RANK instead of LIMIT, otherwise the cut-off is arbitrary."
- "I normalise by default and denormalise on purpose, once I know who keeps the copy in sync."
