---
title: "Databases: ERDs, foreign keys, JOINs and GROUP BY"
description: "The dashboard says Lan spent 45 million, accounting says 15 million, and the SQL reports no error. We follow that number to see how tables are connected, why a JOIN multiplies rows, and how to write the report correctly."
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
A `JOIN` builds a new table in which every row is a matching pair, so the number of rows can multiply and your totals multiply with it. When you need sums from two child tables, reduce each one to a single row per customer first and join afterwards. To keep customers who haven't bought anything, use `LEFT JOIN` and don't filter the right-hand table in `WHERE`.
:::

::::sheet
### 1-1, 1-n and n-n relationships in an ERD
An **ERD** is a drawing of entities, attributes and relationships, made before any `CREATE TABLE`. Each relationship becomes a **foreign key** (FK) or a junction table.

| Relationship | Example | Implementation |
| --- | --- | --- |
| 1-1 | Student and ID card | FK plus `UNIQUE` |
| 1-n | Course with many chapters | FK on the "many" side |
| n-n | Students and subjects | Junction table, composite PK |

### ON DELETE: NO ACTION, CASCADE and SET NULL
By default (`NO ACTION`) the database won't delete a parent that still has children. `CASCADE` deletes the children too, and `SET NULL` clears their FK.

- Keep the default for important data such as orders.
- With `CASCADE`, one `DELETE` can remove thousands of rows.
- MySQL indexes FK columns itself, PostgreSQL does not.

### INNER JOIN and LEFT JOIN
`INNER JOIN` keeps only pairs of rows that match the `ON` condition. `LEFT JOIN` keeps every left row, with NULL on the right when nothing matches.

```sql
-- Every student, NULL if they borrow nothing
SELECT s.name, b.title
FROM student s
LEFT JOIN book b
  ON b.borrower_id = s.id
 AND b.year > 2020; -- in ON, not in WHERE
```

### GROUP BY, WHERE and HAVING
`WHERE` filters single rows before grouping. `HAVING` filters the groups by aggregate results such as `SUM` or `COUNT`.

```sql
SELECT customer_id, SUM(total) AS spent
FROM orders
WHERE status = 'PAID'
GROUP BY customer_id
HAVING SUM(total) > 10000000;
```

### Execution order of a SELECT statement
The database logically processes `FROM` before `SELECT`. That is why `WHERE` cannot use an alias while `ORDER BY` can.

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
- A 1-1 without `UNIQUE` on the FK is really 1-n.
- An n-n table has a composite PK and an index on the second FK.
- After a `LEFT JOIN`, count with `COUNT(right_column)`.
- Every `SELECT` column must be in `GROUP BY` or an aggregate.
### Interview points
- How do WHERE and HAVING differ? → WHERE filters rows first, HAVING filters groups after.
- Why can't WHERE use an alias? → WHERE runs before SELECT creates it.
- How do you model n-n? → A junction table with a composite PK of two FKs.
### Common mistakes
- A right-table condition in `WHERE` turns `LEFT JOIN` into `INNER JOIN`.
- Joining two 1-n child tables at once causes a **fan-out** that multiplies `SUM`.
- MySQL 8 rejects `SELECT * ... GROUP BY age` with error 1055.
::::

The dashboard says a customer named Lan spent 45 million this month. Accounting adds up the orders and gets 15 million. The SQL behind it runs in 20 ms with no error, and the tests pass. Lan has 5 orders and 3 saved delivery addresses, while every customer in the test data has just one address.

45 is exactly 15 times 3, and 3 is the number of addresses. To see how an address can multiply money, look at how these three tables are connected.

## One-to-many relationships, foreign keys and ERDs

One customer has many orders, and each order belongs to one customer. That is a one-to-many relationship (1-n). To store it, each row in `orders` has a `customer_id` column with the customer's id. A column that points to another table like this is a foreign key, and the database refuses an order that points to a customer who doesn't exist. `address` works the same way. The foreign key always sits on the "many" side.

There are two more kinds. One user with one profile is one-to-one: the foreign key gets a `UNIQUE` so nobody ends up with two profiles. Students and courses are many-to-many, so you need a table in between, where each row is one pair of a student and a course.

Draw the tables as boxes and connect them with lines before you type `CREATE TABLE`, and you have an ERD (entity relationship diagram). A line that ends in a crow's foot means "many".

Foreign keys also decide what happens on delete. By default the database won't delete a customer who still has orders. With `ON DELETE CASCADE`, deleting the customer deletes all of their orders as well. I only use it for rows that mean nothing on their own, such as the items in a shopping cart.

## Joining two child tables multiplies rows (fan-out)

`JOIN` matches rows from two tables using the condition after `ON`. When you are new to it, it is easy to think it looks up extra information for each order. What it does is build a new table in which every row is a matching pair. Join Lan to the orders and you get 5 rows. Join the addresses as well, and each of those 5 rows matches all 3 addresses.

```mermaid
flowchart LR
  C["1 customer"] --> O["5 orders"]
  C --> A["3 addresses"]
  O --> J["JOIN both: 15 rows"]
  A --> J
  J --> S["SUM(total) tripled"]
```

`GROUP BY c.id` then folds those 15 rows into one row for Lan, and `SUM` has added each order three times. The database did what it was told, so no error appears. This bug is called fan-out.

Before I write a `SUM` or a `COUNT`, I ask what each row stands for at that point. Before the addresses are joined, a row is one order. Afterwards it is one order together with one address, and adding up money over rows like that is wrong.

## GROUP BY in a subquery before the JOIN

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

With Lan's data, the first query returns 45,000,000 and 15 addresses, and the second returns 15,000,000 and 3. The part in parentheses is a subquery. It produces a temporary table with a single row per customer, so joining it can't multiply anything.

You will see people fix this with `SUM(DISTINCT o.total)`. Don't, because Lan has two orders of 3 million each, and one of them would be dropped.

## LEFT JOIN keeps customers with no orders

A plain `JOIN`, in full `INNER JOIN`, only keeps rows that have a match, so customers without orders disappear from the report. `LEFT JOIN` keeps every row of the table on the left, and when there is no match the cells from the right are NULL, meaning empty. `COALESCE(o.spent, 0)` turns that empty cell into 0.

One common mistake cancels the effect of `LEFT JOIN`. If you put `WHERE o.status = 'PAID'` at the end of the query, a customer with no orders has NULL in `o.status`, doesn't match, and is removed. Put the condition after `ON`, or inside the subquery as above. Counting has a similar trap: `COUNT(*)` counts the empty row too, so a customer with no orders shows 1. Count a column from the right-hand table, `COUNT(o.id)`, and you get 0.

## HAVING filters groups by total, WHERE filters rows

Say you only want customers who spent more than 10 million. `WHERE SUM(total) > 10000000` gives you an error, because `WHERE` filters single rows before `GROUP BY` puts them into groups, and at that point there is no total to compare. To filter by a group's total, use `HAVING SUM(total) > 10000000`. `SELECT` comes first in the text but is processed after `HAVING`, which is also why `WHERE` doesn't know the name `spent` that you gave there.

The next part is about [normalization](https://steelreed.com/en/posts/database-phan-2/), or how to decide which data goes into which table.

## Exercises

### Exercise 1: Find the LEFT JOIN bugs in an AI-written report

You need every customer, with revenue from paid orders since the start of 2026 and the number of support tickets. The AI gives you this and adds "it uses LEFT JOIN, so no customer is missing". Find the bugs, come up with data that reveals them, then fix it.

```sql
SELECT c.name, SUM(o.total) AS revenue, COUNT(t.id) AS tickets
FROM customer c
LEFT JOIN orders o ON o.customer_id = c.id
LEFT JOIN ticket t ON t.customer_id = c.id
WHERE o.status = 'PAID' AND o.created_at >= '2026-01-01'
GROUP BY c.id, c.name;
```

::::deep[Solution to Exercise 1]
It has both bugs from this post. `WHERE o.status = 'PAID'` removes every customer without orders. Orders and tickets are two child tables joined at the same time, so a customer with 2 orders and 3 tickets becomes 6 rows, with revenue tripled and tickets doubled.

Data to try: customer A has 2 paid orders (100 and 200) and 3 tickets, customer B has nothing. The right answer is A = (300, 3) and B = (0, 0). The AI's query gives A = (900, 6) and no B.

Fix it the same way as above: one subquery sums `orders` with the `PAID` and date conditions inside, another counts `ticket`, `LEFT JOIN` both to `customer`, and `COALESCE` to 0.
::::

### Exercise 2: ON DELETE CASCADE removes 41,000 rows by mistake

An admin runs `DELETE FROM teacher WHERE id = 17` for a teacher who has left, and there is no error. An hour later someone notices that 6 courses, 3,200 `enrollment` rows and 41,000 `lesson_progress` rows are gone. Last week an AI wrote a migration that put `ON DELETE CASCADE` on every foreign key "to keep things clean". What happened, what do you do in the first 15 minutes, and where is the real fix?

::::deep[Solution to Exercise 2]
Deleting the teacher deleted the courses, and the courses took their chapters, lessons, progress and enrollments with them. The database only did what had been declared.

First switch off the delete-teacher feature. Then restore the backup plus the change log (MySQL's binlog) up to just before the `DELETE`, on a separate database server, and copy the lost rows back.

For the long run, `course.teacher_id` should be `SET NULL` or `RESTRICT`. Foreign keys to `enrollment` and `lesson_progress` stay at the default, which doesn't spread deletes. A teacher who leaves only needs a status change to `INACTIVE`, with no delete at all.
::::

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
