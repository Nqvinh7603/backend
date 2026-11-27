---
title: "Databases: ERDs, foreign keys, JOINs and GROUP BY"
description: "Why a SQL report comes out three times too high or drops rows: ERDs and foreign keys for 1-1, 1-n and n-n, ON DELETE, JOINs, GROUP BY, HAVING, the logical order of SELECT, and how to review SQL an AI wrote."
date: 2026-11-17
area: database
level: junior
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

- Every relationship becomes a foreign key: 1-1 adds `UNIQUE`, 1-n puts the FK on the many side, n-n uses a junction table.
- A JOIN multiplies rows along relationships; before `SUM` or `COUNT`, ask what one row now stands for.
- Joining two 1-n child tables at once multiplies totals (fan-out): aggregate each table first, then join.
- After a LEFT JOIN, right-table conditions go in `ON`, and you count with `COUNT(right-table column)`.
- `WHERE` filters rows, `HAVING` filters groups; logical order FROM → WHERE → GROUP BY → HAVING → SELECT → ORDER BY → LIMIT.

**Read on if:** you write reports in SQL, or you're about to review JOINs and GROUP BYs an AI wrote.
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

## 1. The real problem

The dashboard says VIP customer Lan spent **45 million** this month; accounting says **15 million**. The query runs in 20 ms, no errors, tests green because every sample customer has one address. Lan has 5 orders and 3 shipping addresses.

## 2. Why a JOIN breaks the numbers

**Key idea:** a JOIN doesn't "look up extra info" for each row; it builds a new table where each row is a matching pair, so row counts multiply along relationships.

```mermaid
flowchart LR
  O["Lan's orders<br/>5 rows"] --> J{"JOIN on customer_id"}
  A["Lan's addresses<br/>3 rows"] --> J
  J --> R["15 rows<br/>each order repeated 3 times"]
  R --> S["SUM = 3 × real revenue"]
```

What changes is the **grain**: before the JOIN one row is one order, after it one row is an (order, address) pair. The aggregate runs on the new grain and nobody notices. The four most common silent bugs:

| Bug | Symptom | Root cause |
| --- | --- | --- |
| **Fan-out** | totals doubled or tripled | two 1-n child tables joined at the same level |
| LEFT JOIN turned INNER | customers with no orders vanish | right-table condition in `WHERE` |
| `COUNT(*)` after LEFT JOIN | a customer with 0 orders shows 1 | counts the NULL row too |
| Column outside `GROUP BY` | name taken from an arbitrary row | MySQL 5.6 and earlier, or `ONLY_FULL_GROUP_BY` turned off |

This isn't a MySQL quirk: PostgreSQL, pandas `merge` and ORM fetch joins multiply rows the same way, because that is what a join is.

## 3. Mental model

**Key idea:** when designing, each relationship becomes exactly one constraint; when querying, state the grain before you aggregate.

A constraint that lives in the database binds every piece of code that writes to it. When querying, write down "each result row is one ___"; if a JOIN changes that sentence, every `SUM` and `COUNT` after it needs a second look.

| Approach | Use when | Don't use when |
| --- | --- | --- |
| INNER JOIN | you only need rows with a partner on both sides | you must keep customers with no orders |
| LEFT JOIN | keep every left row, including zero counts | the right-table condition sits in `WHERE` |
| Aggregate in a subquery, then join | totals from two or more 1-n child tables | there is only one child table |
| `EXISTS` / `NOT EXISTS` | you only need "is there one or not" | you need columns from the other table |
| `ON DELETE CASCADE` | children are meaningless without the parent, few rows | orders, payments, enrolments |
| `RESTRICT` (default) | important data, deliberate deletes | |

The logical order FROM → WHERE → GROUP BY → HAVING → SELECT → ORDER BY → LIMIT decides where aliases work.

## 4. In SQL and Java

**Key idea:** fix fan-out by collapsing each child table to one row per customer before joining; Java only sends the SQL, so the bug survives unchanged.

```sql
-- Wrong: 5 orders × 3 addresses = 15 rows, SUM tripled
SELECT c.id, SUM(o.total) AS spent, COUNT(a.id) AS addresses
FROM customer c
JOIN orders o  ON o.customer_id = c.id
JOIN address a ON a.customer_id = c.id
GROUP BY c.id;

-- Right: collapse each child table to one row per customer, then join
SELECT c.id,
       COALESCE(o.spent, 0)     AS spent,
       COALESCE(a.addresses, 0) AS addresses
FROM customer c
LEFT JOIN (SELECT customer_id, SUM(total) AS spent
           FROM orders WHERE status = 'PAID'
           GROUP BY customer_id) o ON o.customer_id = c.id
LEFT JOIN (SELECT customer_id, COUNT(*) AS addresses
           FROM address GROUP BY customer_id) a ON a.customer_id = c.id;
```

Because `status = 'PAID'` sits inside the subquery, customers with no orders stay, with `spent = 0`. JDBC, jOOQ and JPA all send this query as is (Hibernate and fetch joins: the «JOINs» fold).

Other languages: Go (`database/sql`, sqlc), Node.js (Knex, Prisma), C# (EF Core) hit the same bug. Examples run on MySQL 8.4 LTS (InnoDB); tables, primary keys and NULL are in [post 1](/en/posts/database).

::::deep[Modelling: the ERD]
An **ERD** (Entity-Relationship Diagram) has **entities** (Student, Course, Teacher...), **attributes** (id, name, date of birth...) and **relationships** (1-1, 1-n, n-n).

The running example is an online course platform, drawn in full in extra drill 1 (section 6).

**1.1. Three kinds of relationship**

| Relationship | Example | How to implement |
| --- | --- | --- |
| **1-1** | A student has exactly one student card | FK on one side **plus `UNIQUE`** |
| **1-n** | A course has many chapters | FK on the **many** side (`chapter.course_id`) |
| **n-n** | Students take many subjects; subjects have many students | A **junction table** with two FKs |

```mermaid
erDiagram
  STUDENT ||--|| STUDENT_CARD : "has"
  COURSE  ||--o{ CHAPTER      : "contains"
  STUDENT ||--o{ STUDENT_SUBJECT : "enrolls"
  SUBJECT ||--o{ STUDENT_SUBJECT : "is taken in"
```

**1.2. Relational databases, primary keys and foreign keys**

A **foreign key (FK)** is a column that points to the PK (or a UNIQUE column) of another table. The DBMS refuses an FK value that points to a non-existent row: **referential integrity**.

```sql
CREATE TABLE student (
  id   BIGINT AUTO_INCREMENT PRIMARY KEY,
  name VARCHAR(100) NOT NULL
);

-- 1-1: the UNIQUE on student_id is what turns 1-n into 1-1
CREATE TABLE student_card (
  id         BIGINT AUTO_INCREMENT PRIMARY KEY,
  student_id BIGINT NOT NULL UNIQUE,
  issued_on  DATE   NOT NULL,
  CONSTRAINT fk_card_student FOREIGN KEY (student_id) REFERENCES student(id)
);

-- 1-n: FK on the "many" side
CREATE TABLE book (
  id          BIGINT AUTO_INCREMENT PRIMARY KEY,
  title       VARCHAR(200) NOT NULL,
  borrower_id BIGINT NULL,
  CONSTRAINT fk_book_student FOREIGN KEY (borrower_id) REFERENCES student(id)
);

-- n-n: junction table with a composite PK to prevent duplicate enrolments
CREATE TABLE subject (
  id   BIGINT AUTO_INCREMENT PRIMARY KEY,
  name VARCHAR(100) NOT NULL
);
CREATE TABLE student_subject (
  student_id  BIGINT   NOT NULL,
  subject_id  BIGINT   NOT NULL,
  enrolled_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (student_id, subject_id),
  KEY idx_ss_subject (subject_id),
  CONSTRAINT fk_ss_student FOREIGN KEY (student_id) REFERENCES student(id),
  CONSTRAINT fk_ss_subject FOREIGN KEY (subject_id) REFERENCES subject(id)
);
```

:::pitfall[A 1-1 relationship needs `UNIQUE` on the foreign key, or it is really 1-n]{level=junior}
Without **`UNIQUE`** a student can still have many cards. Put the FK on the *dependent* table (the card), always with `UNIQUE`.
:::

| Junction-table trap | Fix |
| --- | --- |
| Auto-increment `ID` as PK, **no `UNIQUE(student_id, subject_id)`**: duplicate enrolments | Composite PK as above, or surrogate id + unique constraint |
| Composite PK `(student_id, subject_id)` doesn't help "students of subject Y" | Add an index on `(subject_id)`, like `idx_ss_subject`; **PostgreSQL doesn't index FKs for you** |
::::

::::deep[Foreign key details and common DDL mistakes]
- Entities in the example: Teacher, Student, Course, Chapter, Lesson, Admin.
- A relational database splits data into tables (each table an entity) linked by keys. A **primary key (PK)** uniquely identifies each row.
- Adding `student_id` as an FK on the card table without `UNIQUE` makes it really 1-n.
- The FK is the "common ground" that links two tables. Technically a 1-1 FK can go on either side; put it on the dependent table because a card can't exist without a student.
- A surrogate id is a generated id with no business meaning.
- Column order in a composite PK matters: `(student_id, subject_id)` is great for "subjects of student X". MySQL creates an index for an FK automatically if none exists; **PostgreSQL doesn't**.
- Hand-written DDL often has typos (`create table chaper`, a trailing comma before `)`, a Course table with a `SUBJECT_ID` column, a Chapter table with `BOOK_ID`). Run it as-is and you'll get syntax errors.
- A common way to implement a 1-1 Student → Address is `address_id` on student, again **without `UNIQUE`**, so it's really n-1. Sample data needs to be right too: putting Hanoi's Hà Đông district in Ho Chi Minh City is a small slip, but wrong sample data lets tests "pass" on meaningless data.
::::

::::deep[Modelling: the ERD (continued)]
**1.3. `ON DELETE` and `ON UPDATE`**

| Option | Behaviour |
| --- | --- |
| `RESTRICT` / `NO ACTION` (default) | Block deleting the parent while children exist |
| `CASCADE` | Delete the children too |
| `SET NULL` | Set the children's FK to NULL |

:::tradeoff[`ON DELETE CASCADE` vs `RESTRICT` on a foreign key]{level=mid}
With `CASCADE`, one `DELETE` can silently remove thousands of rows across three other tables. Orders, payments: keep `RESTRICT` and delete deliberately in code, or use soft delete ([post 5 of this series](/en/posts/database-phan-3)).
:::

**1.4. Two ways to draw an ERD: Chen and crow's foot**

Interviews and schema design use **crow's foot** (like the mermaid diagrams in this blog); **Chen** (rectangles, ellipses, diamonds) you only need to read.
::::

::::deep[Chen and crow's foot notation: comparison and examples]
Same model, different drawing. Chen suits conceptual analysis; crow's foot is compact, close to the actual tables, and the default in MySQL Workbench and dbdiagram.io.

| Meaning | Chen | Crow's foot (mermaid in this blog) |
| --- | --- | --- |
| Entity | Rectangle | Box with the table name |
| Attribute | Ellipse attached to the entity; key attributes are underlined | A line inside the box, marked `PK`/`FK` |
| Relationship | Diamond with a verb: *study*, *teach*, *have*, *borrow* | A connecting line, with the verb as its label |
| Cardinality | `1`, `N`, `M` written next to the line | Symbols at the line ends: `\|\|` exactly one, `\|o` zero or one, `}\|` one or many, `}o` zero or many |

The library example (a student has one card, borrows many books and takes many subjects), redrawn in Chen style:

```mermaid
flowchart LR
  SUB[Subject] ---|N| STUDY{study}
  STUDY ---|N| STU[Student]
  STU ---|1| BORROW{borrow}
  BORROW ---|N| BOOK[Book]
  STU ---|1| HAVE{have}
  HAVE ---|1| CARD[Card]
  STU --- SID([student_id - key])
  BOOK --- BID([book_id - key])
```

And in crow's foot, which is explicit about mandatory vs optional: a book may not be borrowed by anyone (`|o`), and a student may not have a card yet (`o|`):

```mermaid
erDiagram
  SUBJECT }o--o{ STUDENT : study
  STUDENT |o--o{ BOOK : borrows
  STUDENT ||--o| CARD : has
```

:::tradeoff[Chen or crow's foot notation for an ERD]{level=junior}
Chen suits **conceptual analysis**: it shows a relationship as a "verb" that can carry attributes, but the diagram balloons because every attribute is an ellipse. Crow's foot is compact, close to the **actual tables** (columns, PK/FK) and shows mandatory vs optional, so it's the default for schema design. Interviews mostly use crow's foot; being able to read Chen is enough.
:::
::::

::::deep[JOINs: reading from several tables]
```mermaid
flowchart LR
  subgraph INNER["INNER JOIN"]
    i1["Only rows that match in both tables"]
  end
  subgraph LEFT["LEFT JOIN"]
    l1["Every row of the left table + matching right rows (NULL if none)"]
  end
  subgraph RIGHT["RIGHT JOIN"]
    r1["Every row of the right table + matching left rows (NULL if none)"]
  end
```

```sql
-- INNER JOIN: students and the books they've borrowed (only those who borrowed)
SELECT s.name, b.title
FROM student s
INNER JOIN book b ON b.borrower_id = s.id;

-- LEFT JOIN: every student; title is NULL for those who borrowed nothing
SELECT s.name, b.title
FROM student s
LEFT JOIN book b ON b.borrower_id = s.id;

-- Every book; name is NULL for books nobody has borrowed.
-- You could write a RIGHT JOIN, but swapping the tables and using LEFT JOIN reads better.
SELECT b.title, s.name
FROM book b
LEFT JOIN student s ON s.id = b.borrower_id;
```

Sample data: An borrowed 2 books, Binh and Chi borrowed none, SICP is on the shelf.

| Query | Result |
| --- | --- |
| INNER | (An, Clean Code), (An, DDIA) |
| LEFT from student | (An, Clean Code), (An, DDIA), (Binh, NULL), (Chi, NULL) |
| LEFT from book | (Clean Code, An), (DDIA, An), (SICP, NULL) |

:::pitfall[A right-table condition in `WHERE` turns a LEFT JOIN into an INNER JOIN]{level=mid}
`LEFT JOIN book b ON b.borrower_id = s.id AND b.year > 2020` keeps every student. `... WHERE b.year > 2020` drops students with no books (because `NULL > 2020` is UNKNOWN), silently turning the LEFT JOIN into an INNER JOIN.
:::

:::pitfall[Joining two one-to-many relations at once multiplies aggregates (fan-out)]{level=mid}
A customer with 5 orders and 3 addresses, joined to both, gives 15 rows: `SUM(order.total)` is tripled. Fix: aggregate in a subquery first, then join.
:::

FK columns almost always need an index, because MySQL mostly executes joins as **nested loop joins**.

In Java, Hibernate blocks the most common fan-out: fetch-joining two `List` collections in one query throws `MultipleBagFetchException`; the fix is one collection fetch per query. Examples run on MySQL; where PostgreSQL differs, each fold says so.
::::

::::deep[RIGHT, FULL, CROSS, self joins and join algorithms]
A RIGHT JOIN keeps **every row of the right table**; the common definition "returns rows from the left table and matching rows from the right" is wrong.

| Type | Notes |
| --- | --- |
| **`FULL OUTER JOIN`** | PostgreSQL has it, MySQL doesn't; emulate it with `LEFT JOIN ... UNION ... RIGHT JOIN` |
| **`CROSS JOIN`** | Cartesian product (every pair of rows), N × M rows; forget the join condition and that's what you get |
| **Self join** | A table joined to itself: `employee e JOIN employee m ON e.manager_id = m.id` |

Nested loop join: for each outer row, look up the inner table; with an index on the join column, each lookup is one B+tree descent. Since 8.0.18 MySQL also has a **hash join** for non-indexed joins, and PostgreSQL also has **merge joins**.

How the three algorithms run, what each needs in indexes or memory, and when the planner picks which (real PostgreSQL plans, a Java simulation): [How joins run: nested loop, hash join, merge join](/en/posts/join-algorithm-va-partition).
::::

::::deep[GROUP BY and HAVING]
**Key idea:** `WHERE` filters **rows** before grouping; `HAVING` filters **groups** by their aggregate results.

`GROUP BY` collapses rows with the same values and computes `COUNT`, `SUM`, `AVG`, `MAX`, `MIN` per group.

```sql
-- Count books per publishing city
SELECT publisher_city, COUNT(*) AS book_count
FROM book
GROUP BY publisher_city;

-- Subjects where every exam score is above 7, with the number of attempts
SELECT subject_name, COUNT(*) AS attempts
FROM exam_result
GROUP BY subject_name
HAVING MIN(score) > 7;

-- WHERE and HAVING together: only paid orders,
-- then only customers who spent more than 10M
SELECT customer_id, SUM(total) AS spent
FROM orders
WHERE status = 'PAID'
GROUP BY customer_id
HAVING SUM(total) > 10000000;
```

A handy trick: `HAVING MIN(score) > 7` means "**every** row in the group satisfies it", while `HAVING MAX(score) > 7` means "**at least one** row does".

**Golden rule:** every column in `SELECT` must be in `GROUP BY`, inside an aggregate, or **functionally dependent** on a grouped column (grouping by the PK `teacher.id` lets you select `teacher.name`). MySQL 8 enables `ONLY_FULL_GROUP_BY` by default to enforce this.

:::pitfall[`SELECT * ... GROUP BY age` is rejected by MySQL 8]{level=junior}
MySQL 8 fails with error 1055: `id`, `name`... are neither in `GROUP BY` nor functionally dependent on `age`. Write it properly: `SELECT age, COUNT(*) FROM student GROUP BY age`.
:::
::::

::::deep[Functional dependency and GROUP BY in older MySQL]
- Functionally dependent: its value is uniquely determined by the grouped column. PostgreSQL also accepts the PK-dependency case.
- GROUP BY is often illustrated with `select * from student` and then `group by age`, as if the result were one full row per age. That's an error under `ONLY_FULL_GROUP_BY`.
- MySQL 5.6 and earlier run it but return values from an arbitrary row in each group, a classic source of bugs.
- To see the names in each group: `SELECT age, GROUP_CONCAT(name ORDER BY name) FROM student GROUP BY age` (PostgreSQL: `string_agg`).
- To deliberately take any value from the group (when you know every row agrees), MySQL has `ANY_VALUE(address)`: it states the intent instead of switching off `ONLY_FULL_GROUP_BY`.
- MySQL treats a column as functionally dependent when you grouped by the PK or a `UNIQUE NOT NULL` column; PostgreSQL only accepts the PK case.
::::

::::deep[The logical execution order of SELECT]
**Key idea:** we *write* `SELECT` first, but the DBMS *logically processes* `FROM` first, so clauses that run before `SELECT` can't see aliases.

```mermaid
flowchart LR
  A["1. FROM + JOIN"] --> B["2. WHERE"] --> C["3. GROUP BY"] --> D["4. HAVING"] --> E["5. SELECT<br/>(expressions, aliases, window functions)"] --> F["6. DISTINCT"] --> G["7. ORDER BY"] --> H["8. LIMIT / OFFSET"]
```

| Clause | Can use | Why |
| --- | --- | --- |
| `WHERE` | **No** aliases, no aggregates | SELECT hasn't run, groups don't exist yet; filter aggregates with `HAVING` |
| `ORDER BY` | Aliases | Runs after `SELECT` |
| `LIMIT` | — | Runs last: `LIMIT 10` doesn't make grouping/sorting cheaper unless an index lets the engine stop early |

This is the **logical** order; the optimizer may change the **physical** order as long as the result is the same.
::::

::::deep[Aliases by dialect and the physical order]
- MySQL allows aliases in `GROUP BY` and `HAVING`. PostgreSQL allows them in `GROUP BY`/`ORDER BY` but **not** in `HAVING`/`WHERE`. Repeat the expression in `HAVING` to stay portable.
- Changing the physical order means pushing predicates down early, using an index to skip sorting.
::::

::::deep[References]
- MySQL 8.4: [FOREIGN KEY constraints](https://dev.mysql.com/doc/refman/8.4/en/create-table-foreign-keys.html): InnoDB creates an index on an FK column if none exists; without an `ON DELETE` clause the default is `NO ACTION`, which in InnoDB behaves like `RESTRICT`.
- MySQL 9.7: [GROUP BY handling](https://dev.mysql.com/doc/refman/9.7/en/group-by-handling.html): `ONLY_FULL_GROUP_BY` on by default, functional dependency via PK or `UNIQUE NOT NULL`, `ANY_VALUE()`, aliases in `GROUP BY`/`HAVING`.
- MySQL 9.7: [JOIN clause](https://dev.mysql.com/doc/refman/9.7/en/join.html): the grammar has no `FULL OUTER JOIN`.
- PostgreSQL (current, 19): [SELECT](https://www.postgresql.org/docs/current/sql-select.html): aliases work in `ORDER BY` and `GROUP BY`, not in `WHERE` or `HAVING`; functional dependency only via a grouped PK; `FULL OUTER JOIN` is supported.
- Hibernate: [`MultipleBagFetchException`](https://docs.hibernate.org/orm/7.4/javadocs/org/hibernate/loader/MultipleBagFetchException.html).
::::

## 5. Working with AI

**Key idea:** AI writes syntactically correct SQL fast; what it gets wrong is the grain and the unmatched rows, because the sample data it invents is too "clean".

**Hand to the AI:** DDL from an ERD you've already settled, sample data with edge cases (a customer with 0 orders, one with 3 addresses, a course with no teacher), a first draft of the report query, an explanation of `EXPLAIN`.

**Check yourself in AI-written code:**

- [ ] The sentence "each result row is one ___" is in a comment or the PR description.
- [ ] No `SUM` or `COUNT` over two 1-n child tables joined at the same level.
- [ ] After a `LEFT JOIN`, right-table conditions are in `ON`, counts use `COUNT(right-table column)`.
- [ ] Every `SELECT` column is in `GROUP BY`, inside an aggregate, or dependent on a grouped PK.
- [ ] Every `LIMIT`/`OFFSET` comes with an `ORDER BY` on a unique column.
- [ ] Important tables have no `ON DELETE CASCADE`; on PostgreSQL FK columns have their own index.
- [ ] It was run on edge-case data and one number was checked against another source.

**Sample prompt:**

```text
Here is the schema (DDL) and a revenue-per-customer report query.
1. For each JOIN, say what one row represents after that step.
2. Point out any fan-out, any LEFT JOIN turned into an INNER JOIN, any COUNT(*) counting NULL rows.
3. Generate sample data with: a customer with 0 orders, a customer with 2 orders and 3 addresses; write down the expected result.
4. Rewrite the query so it runs on both MySQL 8.4 and PostgreSQL.
Don't optimise for performance until the result matches the sample data.
```

## 6. Exercises for the AI era

**Key idea:** train judgment on SQL someone else wrote: find the wrong grain, pick the right query, read a data-loss incident.

### Exercise 1: Review a report query an AI wrote

Requirement: "every customer, with revenue from paid orders since the start of 2026 and the number of support tickets". The AI returns the query below, saying "it uses LEFT JOIN, so no customer is missed". Find the bugs, give test data, then fix it.

```sql
SELECT c.name, SUM(o.total) AS revenue, COUNT(t.id) AS tickets
FROM customer c
LEFT JOIN orders o ON o.customer_id = c.id
LEFT JOIN ticket t ON t.customer_id = c.id
WHERE o.status = 'PAID' AND o.created_at >= '2026-01-01'
GROUP BY c.id, c.name;
```

::::deep[Exercise 1 solution]
Three bugs stacked on each other:

- `WHERE o.status = ...` drops every customer without orders (their `o.*` columns are NULL), so the first LEFT JOIN becomes an INNER JOIN. "No customer is missed" is false.
- Orders and tickets are two 1-n child tables at the same level: a customer with 2 orders and 3 tickets gives 6 rows; `revenue` is tripled, `tickets` doubled.
- `COUNT(t.id)` is the right shape, but it's still multiplied by the fan-out.

Test data: customer A has 2 PAID orders (100 + 200) and 3 tickets; customer B has nothing. Expected: A = (300, 3), B = (0, 0). The AI's query returns A = (900, 6) and no B.

```sql
SELECT c.name,
       COALESCE(o.revenue, 0) AS revenue,
       COALESCE(t.tickets, 0) AS tickets
FROM customer c
LEFT JOIN (SELECT customer_id, SUM(total) AS revenue
           FROM orders
           WHERE status = 'PAID' AND created_at >= '2026-01-01'
           GROUP BY customer_id) o ON o.customer_id = c.id
LEFT JOIN (SELECT customer_id, COUNT(*) AS tickets
           FROM ticket GROUP BY customer_id) t ON t.customer_id = c.id;
```
::::

### Exercise 2: Pick one of three queries the AI proposed

Requirement: "every teacher with the number of courses they teach", and Quang teaches none. Pick one query, reject the other two with reasons, then change it to count only published courses (`published = 1`).

```sql
-- A
SELECT t.id, t.name, COUNT(*) FROM teacher t
LEFT JOIN course c ON c.teacher_id = t.id GROUP BY t.id, t.name;
-- B
SELECT t.id, t.name, COUNT(c.id) FROM teacher t
LEFT JOIN course c ON c.teacher_id = t.id GROUP BY t.id, t.name;
-- C
SELECT t.id, t.name, COUNT(c.id) FROM teacher t
JOIN course c ON c.teacher_id = t.id GROUP BY t.id, t.name;
```

::::deep[Exercise 2 solution]
- **Pick B.** The LEFT JOIN keeps Quang, and `COUNT(c.id)` skips NULLs, so Quang = 0.
- **A** gives Quang = 1: `COUNT(*)` counts the NULL row the LEFT JOIN produced.
- **C** makes Quang disappear: an INNER JOIN keeps only teachers with courses.
- Counting only published courses: add `AND c.published = 1` to the **`ON`** of B. Put it in `WHERE` and Quang vanishes again, along with teachers who only have drafts.
::::

### Exercise 3: Read a data-loss incident

An admin runs `DELETE FROM teacher WHERE id = 17` for a teacher who left; no error. An hour later: 6 courses, 3,200 `enrollment` rows and 41,000 `lesson_progress` rows are gone. Last week's AI-written migration put `ON DELETE CASCADE` on every FK "to keep things clean". Diagnose, say what you do in the next 15 minutes, and fix the root cause.

::::deep[Exercise 3 solution]
- **Diagnosis:** a cascade chain teacher → course → chapter → lesson → lesson_progress, plus course → enrollment. One valid `DELETE` spread across five tables; the database did exactly what it was told.
- **15 minutes:** disable teacher deletion; restore the affected tables from backup plus binlog up to just before the `DELETE` (point-in-time recovery) into a separate instance, then copy the lost rows back.
- **Root fix:** `course.teacher_id` uses `ON DELETE SET NULL` (a course may have no teacher yet) or `RESTRICT`; every FK into `enrollment` and `lesson_progress` stays on the default `RESTRICT`. A teacher who leaves should be a soft delete (`status = 'INACTIVE'`). Add to the migration review checklist: every `CASCADE` needs a written reason.
::::

::::deep[Extra drill 1: ERD for an online course platform]
All solutions were run on MySQL 8.4.

**Task:** learners enrol in courses and leave ratings and reviews; the platform manages teachers and courses. Four steps: entities, attributes, relationships, tables.

**Step 1, entities:** Teacher, Learner, Course, Chapter, Lesson, Admin, plus Enrollment (a learner in a course, with rating/review) and LessonProgress (progress per lesson), which come out of relationships.

**Steps 2 and 3, attributes and relationships:**

```mermaid
erDiagram
  TEACHER ||--o{ COURSE : teaches
  COURSE  ||--o{ CHAPTER : has
  CHAPTER ||--o{ LESSON : has
  LEARNER ||--o{ ENROLLMENT : makes
  COURSE  ||--o{ ENROLLMENT : receives
  LEARNER ||--o{ LESSON_PROGRESS : tracks
  LESSON  ||--o{ LESSON_PROGRESS : "is tracked in"
  TEACHER {
    int id PK
    string name
  }
  COURSE {
    int id PK
    string title
    int teacher_id FK
  }
  CHAPTER {
    int id PK
    int course_id FK
    string title
    int position
  }
  LESSON {
    int id PK
    int chapter_id FK
    string title
    int position
  }
  LEARNER {
    int id PK
    string name
    string status
  }
  ENROLLMENT {
    int learner_id PK
    int course_id PK
    int rating
    datetime enrolled_at
  }
  LESSON_PROGRESS {
    int learner_id PK
    int lesson_id PK
    string status
    datetime updated_at
  }
```

Admin is left off the diagram because it has no data relationship to courses. **Teacher–Course** is 1-n (`course.teacher_id`): each course has **one** responsible teacher.
::::

::::deep[Admin, and 1-n vs n-n for Teacher–Course]
Admin is a management role; real systems usually merge Admin/Teacher/Learner into one `user` table plus a `role` table.

At step 3 you could draw Teacher n-n Course, but the drills below and the e-learning design in the ORM posts use `course.teacher_id` (1-n).

:::tradeoff[Teacher–Course: a `teacher_id` column (1-n) or a `course_teacher` table (n-n)]{level=mid}
A `course.teacher_id NOT NULL` column (1-n) is simple, joins in one step, and the database guarantees exactly one teacher per course. If the business needs **co-teaching** (several teachers, lead/assistant roles, revenue sharing), switch to `course_teacher(course_id, teacher_id, role, revenue_share, PRIMARY KEY (course_id, teacher_id))`. The cost: every "teachers of this course" query needs one more join, and "exactly one lead teacher" is no longer a simple constraint (you need a conditional unique index or an application check). Ask first, because moving from 1-n to n-n later is a data migration.
:::
::::

::::deep[Extra drill 1 solution, step 4: full DDL and design decisions]
```sql
CREATE TABLE teacher (
  id   INT AUTO_INCREMENT PRIMARY KEY,
  name VARCHAR(100) NOT NULL
);

CREATE TABLE learner (
  id     INT AUTO_INCREMENT PRIMARY KEY,
  name   VARCHAR(100) NOT NULL,
  status VARCHAR(10)  NOT NULL DEFAULT 'ACTIVE'
);

CREATE TABLE course (
  id         INT AUTO_INCREMENT PRIMARY KEY,
  title      VARCHAR(200) NOT NULL,
  teacher_id INT NULL,                         -- a course may not be assigned yet
  FOREIGN KEY (teacher_id) REFERENCES teacher(id)
);

CREATE TABLE enrollment (
  learner_id  INT      NOT NULL,
  course_id   INT      NOT NULL,
  rating      TINYINT  NULL CHECK (rating BETWEEN 1 AND 5),
  enrolled_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (learner_id, course_id),
  KEY idx_enroll_course (course_id),
  FOREIGN KEY (learner_id) REFERENCES learner(id),
  FOREIGN KEY (course_id)  REFERENCES course(id)
);

CREATE TABLE chapter (
  id        INT AUTO_INCREMENT PRIMARY KEY,
  course_id INT NOT NULL,
  title     VARCHAR(200) NOT NULL,
  position  INT NOT NULL,
  FOREIGN KEY (course_id) REFERENCES course(id)
);

CREATE TABLE lesson (
  id         INT AUTO_INCREMENT PRIMARY KEY,
  chapter_id INT NOT NULL,
  title      VARCHAR(200) NOT NULL,
  position   INT NOT NULL,
  FOREIGN KEY (chapter_id) REFERENCES chapter(id)
);

CREATE TABLE lesson_progress (
  learner_id INT NOT NULL,
  lesson_id  INT NOT NULL,
  status     ENUM('IN_PROGRESS', 'COMPLETED') NOT NULL,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (learner_id, lesson_id),
  KEY idx_progress_lesson (lesson_id),
  FOREIGN KEY (learner_id) REFERENCES learner(id),
  FOREIGN KEY (lesson_id)  REFERENCES lesson(id)
);
```

Design decisions worth pointing out:

- "Not started" is **not stored as a row**. No row in `lesson_progress` means the learner hasn't started, so enrolling in a course doesn't insert thousands of rows.
- A `position` column orders chapters and lessons. Don't rely on `id`, because teachers will want to reorder them.
- Two sample queries for this step. "Names of active learners": `SELECT name FROM learner WHERE status = 'ACTIVE';`. "Courses of learner 1": `SELECT c.* FROM enrollment e JOIN course c ON c.id = e.course_id WHERE e.learner_id = 1;`.
::::

::::deep[Extra drill 2: three queries on the student/card/subject model]
**Extra drill 2: Three queries on the student/card/subject model**

Using `student`, `student_card`, `subject` and `student_subject` from the «Modelling: the ERD» fold (section 4).

- **(a)** Each student's details and how many subjects they've taken.
- **(b)** Each student with their card details.
- **(c)** Each subject with the number of students who took it.
::::

::::deep[Extra drill 2 solutions]
**(a)**

```sql
SELECT s.id, s.name, COUNT(ss.subject_id) AS subject_count
FROM student s
LEFT JOIN student_subject ss ON ss.student_id = s.id
GROUP BY s.id, s.name;
```

You need the `LEFT JOIN` and `COUNT(ss.subject_id)` (not `COUNT(*)`), so students with no subjects show up with 0. `COUNT(*)` would count the NULL row produced by the LEFT JOIN and return 1, which is wrong.

**(b)**

```sql
SELECT s.id, s.name, c.id AS card_id, c.issued_on
FROM student s
LEFT JOIN student_card c ON c.student_id = s.id;
```

Thanks to `UNIQUE(student_id)`, each student produces at most one row. Use an `INNER JOIN` if you only want students who already have a card.

**(c)**

```sql
SELECT sub.id, sub.name, COUNT(ss.student_id) AS student_count
FROM subject sub
LEFT JOIN student_subject ss ON ss.subject_id = sub.id
GROUP BY sub.id, sub.name
ORDER BY student_count DESC;
```

The `idx_ss_subject (subject_id)` index stops this from scanning the whole junction table.
::::

::::deep[Extra drill 3: nine GROUP BY/HAVING drills on the course platform]
**Extra drill 3: Nine GROUP BY/HAVING drills on the course platform**

Using the schema from extra drill 1. Sample data: 4 teachers (Quang teaches nothing), 6 courses (Kafka has no teacher yet), 3 learners.

1. Number of courses assigned to each teacher.
2. Same, with the teacher's id and name; only teachers with at least 1 course.
3. Same as 3.2, paginated at most 2 rows per page, return page 2.
4. Same as 3.2, including teachers with no courses.
5. Every learner with all the courses they've enrolled in.
6. Average rating per course, only courses averaging ≥ 4.0.
7. Learners, their courses, and each course's teacher.
8. Learners, their courses, those courses' chapters/lessons, and the status per lesson.
9. For each lesson: course/chapter/lesson, how many learners completed it, are in progress, haven't started.
::::

::::deep[Extra drill 3.1–3.5 solutions: counting, pagination, LEFT JOIN]
**3.1.**

```sql
SELECT teacher_id, COUNT(*) AS course_count
FROM course
WHERE teacher_id IS NOT NULL
GROUP BY teacher_id;
```

Without `WHERE teacher_id IS NOT NULL` you get a `NULL` group holding the unassigned courses.

**3.2.**

```sql
SELECT t.id, t.name, COUNT(c.id) AS course_count
FROM teacher t
JOIN course c ON c.teacher_id = t.id
GROUP BY t.id, t.name;
```

The `INNER JOIN` already drops teachers with no courses, so "≥ 1" holds automatically. If the threshold were 2, add `HAVING COUNT(c.id) >= 2`.

**3.3.**

```sql
SELECT t.id, t.name, COUNT(c.id) AS course_count
FROM teacher t
JOIN course c ON c.teacher_id = t.id
GROUP BY t.id, t.name
ORDER BY t.id
LIMIT 2 OFFSET 2;            -- OFFSET = (page - 1) * size
```

Don't drop the `ORDER BY`: without it, "page 2" isn't stable between calls. On large tables OFFSET also gets slower with every page. The alternative (keyset pagination) is in the [indexes and query performance post](/en/posts/database-phan-3).

**3.4.**

```sql
SELECT t.id, t.name, COUNT(c.id) AS course_count
FROM teacher t
LEFT JOIN course c ON c.teacher_id = t.id
GROUP BY t.id, t.name;
```

Quang shows up with `course_count = 0`. The key is driving from `teacher` and using a `LEFT JOIN`.

**3.5.**

```sql
SELECT l.id, l.name, c.title
FROM learner l
JOIN enrollment e ON e.learner_id = l.id
JOIN course c     ON c.id = e.course_id
ORDER BY l.id, c.id;
```
::::

::::deep[Extra drill 3.6–3.9 solutions: ratings, multi-level joins, conditional aggregation]
**3.6.**

```sql
SELECT c.id, c.title,
       ROUND(AVG(e.rating), 2) AS avg_rating,
       COUNT(e.rating)         AS rating_count
FROM course c
JOIN enrollment e ON e.course_id = c.id
GROUP BY c.id, c.title
HAVING AVG(e.rating) >= 4.0;
```

I added `rating_count`: a 5.0 average from one rating is less trustworthy than 4.6 from 2,000. Real systems usually need a minimum (`HAVING COUNT(e.rating) >= 10`) or a weighted (Bayesian) average.

**3.7.**

```sql
SELECT l.name AS learner, c.title AS course, t.name AS teacher
FROM learner l
JOIN enrollment e ON e.learner_id = l.id
JOIN course c     ON c.id = e.course_id
LEFT JOIN teacher t ON t.id = c.teacher_id
ORDER BY l.id, c.id;
```

`LEFT JOIN teacher` so a course without a teacher doesn't make the enrolment disappear.

**3.8.**

```sql
SELECT l.name  AS learner,
       c.title AS course,
       ch.title AS chapter,
       ls.title AS lesson,
       COALESCE(p.status, 'NOT_STARTED') AS status
FROM enrollment e
JOIN learner l  ON l.id = e.learner_id
JOIN course c   ON c.id = e.course_id
JOIN chapter ch ON ch.course_id = c.id
JOIN lesson ls  ON ls.chapter_id = ch.id
LEFT JOIN lesson_progress p
       ON p.lesson_id = ls.id
      AND p.learner_id = e.learner_id
ORDER BY l.id, c.id, ch.position, ls.position;
```

A common solution has two instructive problems:

1. After the `LEFT JOIN` to the progress table, it `INNER JOIN`s the student table on a column from the progress table, which drops every "not started" lesson (NULL column), so the LEFT JOIN achieves nothing.
2. It has a `GROUP BY` with no aggregates, which is just a disguised `DISTINCT`.

The right approach: start from `enrollment` (who takes which course) to produce every (learner, lesson) pair, then LEFT JOIN progress with **both** `lesson_id` and `learner_id` in the `ON` clause.

**3.9.**

```sql
SELECT c.title  AS course,
       ch.title AS chapter,
       ls.title AS lesson,
       COUNT(e.learner_id)                                AS enrolled,
       COUNT(CASE WHEN p.status = 'COMPLETED'   THEN 1 END) AS completed,
       COUNT(CASE WHEN p.status = 'IN_PROGRESS' THEN 1 END) AS in_progress,
       COUNT(e.learner_id) - COUNT(p.learner_id)          AS not_started
FROM course c
JOIN chapter ch ON ch.course_id = c.id
JOIN lesson ls  ON ls.chapter_id = ch.id
LEFT JOIN enrollment e      ON e.course_id = c.id
LEFT JOIN lesson_progress p ON p.lesson_id = ls.id AND p.learner_id = e.learner_id
GROUP BY c.id, c.title, ch.id, ch.title, ch.position, ls.id, ls.title, ls.position
ORDER BY c.id, ch.position, ls.position;
```

The technique is **conditional aggregation**: `COUNT(CASE WHEN ... THEN 1 END)` counts conditionally in a single pass instead of three subqueries. "Not started" is enrolled learners minus learners with a progress row. Sample output:

| course | chapter | lesson | enrolled | completed | in_progress | not_started |
| --- | --- | --- | --- | --- | --- | --- |
| Java Core | Basics | Variables | 2 | 2 | 0 | 0 |
| Java Core | Basics | Loops | 2 | 0 | 1 | 1 |
| Java Core | OOP | Classes | 2 | 0 | 0 | 2 |
| SQL | Select | WHERE | 2 | 1 | 0 | 1 |

MySQL lets you write the shorter `SUM(p.status = 'COMPLETED')`, but that returns `NULL` (not 0) when every row is NULL, and it doesn't run on PostgreSQL (which has its own `COUNT(*) FILTER (WHERE ...)`). The `COUNT(CASE ...)` form works on both.
::::

## Remember

- [ ] 1-1 needs `UNIQUE` on the FK; an n-n junction table has a composite PK and an index on the second FK.
- [ ] Important data: `RESTRICT`, not `ON DELETE CASCADE`.
- [ ] State the grain after every JOIN; on fan-out, aggregate each child table first.
- [ ] LEFT JOIN + `COUNT(right-table column)` keeps zero-count rows; right-table conditions go in `ON`.
- [ ] The logical order of SELECT decides where aliases work.
- [ ] Review AI-written SQL with edge-case data, not just because the query runs.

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
