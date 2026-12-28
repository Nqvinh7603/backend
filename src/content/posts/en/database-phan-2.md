---
title: "Databases: normalization from 1NF to 5NF, and denormalization"
description: "Lan changes phone number, 37 orders are updated and 83 still have the old one. From there we work out how to split tables so each fact lives in one place, what 1NF to BCNF mean, and the two cases where storing something twice is right."
date: 2026-11-17
area: database
level: mid
access: free
kind: concept
series: backend-fundamentals
tags: [normalization, functional-dependency, normal-forms, bcnf, denormalization]
---

> **Databases** series: [1. Tables and basic SQL](/en/posts/database) · [2. ERD, joins, GROUP BY](/en/posts/database-erd-join-group-by) · **3. Normalization** · [4. Library exercise](/en/posts/database-bai-tap-thu-vien) · [5. Indexes and query performance](/en/posts/database-phan-3) · [6. Transactions and locking](/en/posts/transaction-isolation-locking)

:::summary
A customer's phone number should live in exactly one row, because once it is copied around, sooner or later one copy is forgotten. To find where to split, ask of each column what you need to know to work it out. Split as far as 3NF and stop there. Store something twice only when it is the value at one moment in time, or when you have measured a slow query and have a way to check the copy.
:::

::::sheet
### Why normalize
Normalization splits tables so **each fact is stored in one place**. An "everything in one" table causes three **anomalies** (data going wrong on update, insert, delete).

| Anomaly | Example in a merged orders table |
| --- | --- |
| Update | Changing a phone means editing 3 rows |
| Insert | Can't add a product nobody bought yet |
| Delete | Deleting order 1 loses "P2 is Mouse" |

### The normal forms in order
Every normal form is a rule about **functional dependencies** `A → B` (knowing A fixes one B). Each form includes the previous one.

```mermaid
flowchart TD
  A["1NF: one value per cell"] --> B["2NF: depends on the whole key"]
  B --> C["3NF: no transitive PK → X → Y"]
  C --> D["BCNF: left side is always a superkey"]
  D --> E["4NF: no two independent sets"]
  E --> F["5NF: split only with a cyclic rule"]
```

### 2NF and 3NF by example
Non-key columns describe **"the key, the whole key, and nothing but the key"**. When broken, move the repeated facts to their own table.

- 2NF: `product_name` depends only on `product_id`; split out `product`
- 3NF: `emp_id → zip → city`; split out `zip_code`
- Price at purchase in `order_item` is a historical snapshot, fine

### 4NF and 5NF
4NF and 5NF **depend on business rules**; you can't tell from the data. Before splitting, ask: is there a rule linking these columns?

| Table | When to split |
| --- | --- |
| `(emp, skill, language)` | Skills and languages independent: 4NF |
| `(agent, company, product)` | Only with a cyclic rule: 5NF |

### Deliberate denormalization
Normalization optimizes for correct writes, at the cost of joins on read. **Design normalized first**, and denormalize only with measurements.

- Measure: which query is slow, by how much, at what load
- Every copy has **one source of truth** and a sync mechanism
- Record the reason in the migration or an ADR

### Remember
- 2NF only matters for composite keys.
- A table in 3NF may still not be in BCNF.
- A JSON column fits data always read and written whole.
- Update `comment_count` atomically with `c = c + 1`.
### Interview points
- 2NF vs 3NF? → 2NF: partial key dependency; 3NF: transitive dependency.
- When to denormalize? → With measurements, one source of truth, a recorded reason.
- Is price at purchase duplicate data? → No, it's a historical snapshot to keep.
### Common mistakes
- Calling repeated data across rows a 1NF violation (it's 2NF/3NF).
- Splitting a three-column table for 5NF without a cyclic rule.
- Storing `phone1`, `phone2`, `phone3` instead of a child table.
::::

Lan has placed 120 orders and then gets a new phone number. The `orders` table copies the customer's number into every order, so there are 120 places to change. The update job only touches orders from the last 30 days, which is 37 rows. A month later Lan returns something from an older order, and the courier calls a number that no longer exists. There is no error in the log, because to the database the old number and the new one are equally valid.

You can fix the job, and next time something else will miss a copy. It is safer to keep the phone number in a single row. Splitting tables so that each fact lives in exactly one place is called normalization.

## Ask what each column depends on

Take a table that people often write, `order_line(order_id, product_id, customer_phone, product_name, qty)`. Each row is one product in one order, so the key, the set of columns that points to exactly one row, is the pair `(order_id, product_id)`.

To know `qty` you need both the order and the product. The product name only needs `product_id`. The phone number only needs `order_id`, because the order tells you the customer. "Know A and you get exactly one B" is called a functional dependency and is written `A → B`.

The last two columns depend on only half of the key, so they are copied into every row that has that half. Updates aren't the only trouble. A new product nobody has bought has no order to put its name in. Delete the only order with a mouse in it and you lose the mouse's name. Textbooks call these update, insert and delete anomalies.

The left side of each arrow becomes the key of its own table:

```sql
CREATE TABLE customer (               -- customer_id → name, phone; product likewise
  id    BIGINT PRIMARY KEY,
  name  VARCHAR(100) NOT NULL,
  phone VARCHAR(15)  NOT NULL
);
CREATE TABLE orders (                 -- order_id → customer_id
  id          BIGINT PRIMARY KEY,
  customer_id BIGINT NOT NULL
);
CREATE TABLE order_item (             -- (order_id, product_id) → qty, unit_price
  order_id   BIGINT      NOT NULL,
  product_id VARCHAR(10) NOT NULL,
  qty        INT         NOT NULL CHECK (qty > 0),
  unit_price DECIMAL(12,0) NOT NULL,   -- snapshot of the price at purchase, not a duplicate
  PRIMARY KEY (order_id, product_id)
);
```

When Lan gets a new number, you change one row in `customer`, and old and new orders all read it from there.

```mermaid
flowchart LR
  A["Lan's phone<br/>copied into 120 order rows"] --> B["number changes<br/>the job fixes 37 rows"]
  B --> C["83 rows keep the old number"]
  D["normalized<br/>1 customer row"] --> E["change 1 row<br/>can't drift"]
```

An AI is quick at listing these arrows. Whether "each customer has only one phone number" is true for your shop is something you have to ask the people who run it.

## Names for what we just did

Interviewers will ask about 1NF, 2NF and 3NF. They are names for the mistakes we just removed, from the easiest to spot to the hardest.

1NF wants one value per cell. If you put three phone numbers in one cell, or add columns `phone1` and `phone2`, move them to a child table. 2NF doesn't allow a column that depends on only part of a combined key, like `product_name` above. 3NF doesn't allow a detour: the order gives you the customer, the customer gives you the phone, so the phone belongs with the customer. The line people use to remember it is "the key, the whole key, and nothing but the key".

BCNF is slightly stricter than 3NF, and the fourth and fifth forms are rarely needed. For a system with many writes, such as a shop, I stop at 3NF or BCNF.

::::deep[BCNF, 4NF and 5NF in three examples]
BCNF wants the left side of every arrow to be a key. Say a school has a rule that a student takes each subject with one teacher, and each teacher teaches only one subject. The table `(student, subject, teacher)` is in 3NF, but the left side of `teacher → subject` isn't a key, so the subject name is repeated for every student. Splitting the table removes the repetition, but the database can no longer enforce "one teacher per student per subject", and you have to check that in code.

4NF is about two unrelated lists in one table, such as `(student, course, hobby)`. Three courses and four hobbies become 12 rows. Split it into two tables.

5NF splits three columns into three two-column tables. Only do it when the business confirms a rule that ties the three together in a circle, otherwise joining them back produces rows that never existed.
::::

## The purchase price should be copied

The `product` table already has a price, and `order_item` has a `unit_price` too. Many beginners see the repetition and remove it. Then you raise a price today and last month's revenue goes up as well.

The current price and the price on the day of purchase are two different facts that happen to be equal when the order is placed. When you are not sure, ask whether this copy should change when the original changes. The phone number should. The price already paid and the address already delivered to should not, so keep columns like those.

## Storing it twice to read faster

Splitting tables makes writes easier to get right, but reads have to join more tables. Sometimes that is too slow, for example when the home page counts the comments on every post, and people add a `post.comment_count` column. Repeating data on purpose like this is called denormalizing.

Measure first: which query is slow, and how slow. Then try [adding an index](https://steelreed.com/en/posts/database-phan-3/). If it is still slow, add the counter. The `comment` table remains the source of truth and the counter is only a copy. Increase it with `comment_count = comment_count + 1` in the same transaction that inserts the comment. Also write a query that compares the counter with the real number of comments, run it every night, and raise an alert if any row differs.

To practise splitting tables from scratch, try the [library exercise](https://steelreed.com/en/posts/database-bai-tap-thu-vien/).

## Exercises

### Exercise 1: A schema "already in 3NF"

An AI designs these three tables and notes "normalized to 3NF". Find what is wrong, say which problem is the most dangerous, and fix it.

```sql
CREATE TABLE customer (id BIGINT PRIMARY KEY, name VARCHAR(100),
  email VARCHAR(100), zip VARCHAR(10), city VARCHAR(50));
CREATE TABLE orders (id BIGINT PRIMARY KEY, customer_id BIGINT,
  customer_email VARCHAR(100), created_at DATETIME);
CREATE TABLE order_item (order_id BIGINT, product_id BIGINT, qty INT,
  PRIMARY KEY (order_id, product_id));
```

::::deep[Solution to Exercise 1]
The most dangerous one is that `order_item` has no purchase price. The total of an old order would be calculated from today's price. Add `unit_price NOT NULL` and write a test: create an order at price 100, change the product to 120, and the old order's revenue must still be 100.

`orders.customer_email` takes a detour through the customer, which breaks 3NF. Drop the column. If the shop really needs to keep the invoice email of that one order, rename it `invoice_email` so nobody confuses the two.

`city` takes a detour through `zip` as well. Many systems accept this, because a postal code doesn't always match exactly one city. You can keep it, but write down that it was on purpose.

Finally, the required columns are missing `NOT NULL`, and there are no foreign keys at all.
::::

### Exercise 2: The counter is lower than the real number

A week after `post.comment_count` was added, the comparison query reports 2,314 posts that don't match. The counter is always lower than the real number, and only on posts with a lot of people commenting. The code reads `comment_count`, adds 1 in Java, then runs `UPDATE post SET comment_count = ?`. Why does it drift, what do you do in the first 15 minutes, and what is the real fix?

::::deep[Solution to Exercise 2]
Two people comment at the same moment, both requests read 10 and both write 11. One increase is lost, and this bug is called a lost update. On a quiet post two people rarely comment at the same moment, so it doesn't drift.

The `comment` table is still right, so for now run a job that recounts those 2,314 posts from it in batches, then compare again until nothing differs.

The real fix is to let the database do the adding: `SET comment_count = comment_count + 1`, in the same transaction as the new comment. Run the comparison on a schedule and alert when something differs.
::::

## Useful phrases for interviews

- "Before normalizing, I'd list the functional dependencies, because every normal form is defined in terms of them."
- "This column depends on only part of the composite key, so it violates second normal form."
- "City depends on the key only through the zip code, which is a transitive dependency, so I'd move it to its own table."
- "I usually aim for third normal form or BCNF and denormalize only when I can point to a measured bottleneck."
- "That's not redundancy; it's a historical snapshot of the price at the time of purchase."
- "Every denormalized copy needs a single source of truth and a clear way to keep it in sync."
- "I'd split that table with an expand–contract migration: add the new table, dual-write, backfill in batches, switch reads, and only then drop the old column."
- "A decomposition has to be lossless: joining the pieces back must give exactly the original rows, no more and no fewer."
