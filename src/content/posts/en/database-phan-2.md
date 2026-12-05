---
title: "Databases: normalization from 1NF to 5NF, and denormalization"
description: "Why a customer's phone number drifts between orders: the three anomalies, functional dependencies, the normal forms from 1NF to 5NF, when to denormalize on purpose, and how to review a schema an AI generated."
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
```mermaid
flowchart LR
  A["Lan's phone<br/>copied into 120 order rows"] --> B["number changes<br/>the job fixes 37 rows"]
  B --> C["83 rows keep the old number"]
  D["normalized<br/>1 customer row"] --> E["change 1 row<br/>can't drift"]
```

- Normalization splits tables so **each fact lives in one place**; facts stored in many places drift on update, insert and delete.
- List functional dependencies `A → B` first; each left side becomes the key of its own table.
- 1NF through BCNF say one thing: columns depend on "the key, the whole key, and nothing but the key".
- 4NF and 5NF depend on business rules; the price at purchase is a historical snapshot, not a duplicate.
- OLTP stops at 3NF/BCNF; denormalize with measurements, **one source of truth** and a written reason.

**Read on if:** you design schemas, review AI-generated migrations, or see numbers disagree between two tables.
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

## 1. The problem

The `orders` table stores the customer's phone on every row. Lan has 120 orders and changes her number; the update job only fixes the last 30 days of orders: 37 rows. 83 rows keep the old number, and the courier for a return calls a dead line.

## 2. Key idea

A fact copied into many rows must be updated in every copy; miss one and the data contradicts itself, with no error. The root is a **functional dependency** (`A → B`: knowing A gives exactly one B). In `order_line(order_id, product_id, customer_phone, product_name, qty)` the key is `(order_id, product_id)`, but the phone only needs `order_id` and the product name only `product_id`, so they get copied. Three **anomalies**: updates must hit every copy, an unsold product can't be inserted, deleting an order loses the product name.

| Form | Sign in the table | Fix |
| --- | --- | --- |
| 1NF | cells holding lists, columns `phone1`, `phone2` | a child table |
| 2NF | a column depends on part of a composite key | split by that part |
| 3NF | `PK → X → Y`, X isn't a key | split by X |
| BCNF | a left side that isn't a superkey | split, possibly losing a constraint |

### 2.1 When to stop, when to break the rules?

| Decision | Use when | Don't use when |
| --- | --- | --- |
| Normalize to 3NF/BCNF | the default for OLTP | |
| Split to 4NF, 5NF | the business rule is confirmed | unsure: splitting creates spurious rows |
| Store a snapshot (price at purchase) | the value must stay fixed over time | you need the latest value |
| Denormalize (counter column) | a slow query was measured, there's one source of truth | not measured |

## 3. In SQL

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

Changing a phone number is now one `customer` row. In MongoDB, "embed or reference" is exactly the normalization question.

::::deep[BCNF, 4NF and disciplined denormalization]
- **BCNF**: every functional dependency's left side is a superkey. The classic case: `(student, subject) → teacher` and `teacher → subject`; splitting loses "one teacher per student per subject", which must then be kept by a UNIQUE or in code.
- **4NF**: `(student, course, hobby)` where courses and hobbies are independent: one row per course × hobby. Split into two tables.
- **5NF**: split three columns into three two-column tables only when the business confirms the cyclic rule; otherwise rejoining creates spurious rows.
- **Disciplined denormalization**: one source of truth, atomic updates (`c = c + 1`) in the same transaction, a reconciliation query returning 0 rows, the reason written in an ADR.
::::

## 4. Working with AI

**Hand to AI:** listing functional dependencies from a business description, proposing splits, writing expand–contract migrations and reconciliation queries.

**Check yourself in AI-written code:**

- [ ] Each table has a list of functional dependencies, and every left side is a key.
- [ ] Columns copied from other tables are marked as snapshot or synced copy.
- [ ] Every counter or total column has one source of truth and an atomic update.
- [ ] There's a reconciliation query that returns 0 rows when data is correct.

## 5. Exercises

### Exercise 1: Review an AI-written schema

The AI says "normalized to 3NF". Find what's wrong, point out the most dangerous part, fix it.

```sql
CREATE TABLE customer (id BIGINT PRIMARY KEY, name VARCHAR(100),
  email VARCHAR(100), zip VARCHAR(10), city VARCHAR(50));
CREATE TABLE orders (id BIGINT PRIMARY KEY, customer_id BIGINT,
  customer_email VARCHAR(100), created_at DATETIME);
CREATE TABLE order_item (order_id BIGINT, product_id BIGINT, qty INT,
  PRIMARY KEY (order_id, product_id));
```

::::deep[Solution 1]
- **Most dangerous: `order_item` has no purchase price.** Order totals must be recomputed from the current price, so raising a price today changes last month's revenue. Add `unit_price NOT NULL`. Test: create an order at price 100, change the product price to 120, the old order's revenue must still be 100.
- `orders.customer_email`: `order_id → customer_id → customer_email` is transitive, violating 3NF. Drop it, or rename it `invoice_email` if it's a property of the order itself.
- `customer.zip → city`: transitive; many systems accept it because postal codes don't map cleanly one-to-one to cities. Record the decision.
- Missing `NOT NULL` and foreign keys.
::::

### Exercise 2: Read a drifting-counter incident

A week after adding `post.comment_count`, the reconciliation query finds 2,314 drifted posts, always **lower** than the real count, and only on busy posts. The code reads `comment_count`, adds 1 in Java, then `UPDATE post SET comment_count = ?`. Diagnose it, say what to do in 15 minutes, fix the root cause.

::::deep[Solution 2]
- **Diagnosis:** lost updates. Two requests both read 10 and both write 11; it only drifts under concurrent writes, hence busy posts. The `comment` table is still right as the source of truth.
- **15 minutes:** a job recomputes `comment_count` from `comment` for the 2,314 posts in batches; confirm reconciliation returns 0.
- **Root fix:** `SET comment_count = comment_count + 1` in the same transaction as the insert; schedule the reconciliation with an alert.
::::

## Summary

- Each fact lives in one place; copies breed anomalies.
- Write functional dependencies first; each left side becomes a table's key.
- "The key, the whole key, and nothing but the key."
- The price at purchase is a historical snapshot, not a duplicate.
- Denormalize with measurements, one source of truth and a reconciliation query.

Further reading: [The library exercise](/en/posts/database-bai-tap-thu-vien).

## Useful phrases for interviews

- "Before normalizing, I'd list the functional dependencies, because every normal form is defined in terms of them."
- "This column depends on only part of the composite key, so it violates second normal form."
- "City depends on the key only through the zip code, which is a transitive dependency, so I'd move it to its own table."
- "I usually aim for third normal form or BCNF and denormalize only when I can point to a measured bottleneck."
- "That's not redundancy; it's a historical snapshot of the price at the time of purchase."
- "Every denormalized copy needs a single source of truth and a clear way to keep it in sync."
- "I'd split that table with an expand–contract migration: add the new table, dual-write, backfill in batches, switch reads, and only then drop the old column."
- "A decomposition has to be lossless: joining the pieces back must give exactly the original rows, no more and no fewer."
