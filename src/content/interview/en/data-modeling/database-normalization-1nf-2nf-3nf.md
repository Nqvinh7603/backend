---
title: "What is normalization? State 1NF, 2NF and 3NF briefly?"
level: junior
access: free
order: 110
subtopic: schema-basics
tags: [normalization, schema-design]
posts: [database-phan-2, bai-tap-sql-e-learning]
related: [when-to-denormalize-sql-schema, foreign-keys-and-relationship-tables]
quiz:
  question: "Table `order_items(order_id, product_id, product_name, qty)` with key `(order_id, product_id)`. `product_name` repeats across rows. Which normal form is violated?"
  options:
    - "2NF: `product_name` depends only on `product_id`, part of the composite key"
    - "1NF: data repeated across rows is a repeating group"
    - "3NF: `product_name` depends transitively through `qty`"
    - "None, because every cell holds a single atomic value"
  answer: 0
  why: "A column depending on part of a composite key violates 2NF. Data repeated across rows is not a 1NF violation; 1NF only says each cell holds one atomic value."
  wrong:
    - "1NF only requires one atomic value per cell. Values repeated across rows are not a repeating group."
    - "`product_name` does not depend on `qty`. It depends on `product_id`, part of the key, so the dependency is partial, not transitive."
    - "Atomic cells only satisfy 1NF. The table still breaks 2NF because a column depends on part of the key."
---

## Short answer

Normalization splits tables so each fact is stored only once. That way inserts, updates and deletes don't leave data contradicting itself.

```mermaid
flowchart TD
  A["Raw table"] -->|"atomic cells,<br/>no repeating groups"| N1["1NF"]
  N1 -->|"depends on whole key"| N2["2NF"]
  N2 -->|"remove transitive deps"| N3["3NF"]
```

**3 points to say:**

1. 1NF: one value per cell.
2. 2NF: depend on the whole composite key.
3. 3NF: no dependency through another column.

## 1. Searching for `sql` also returns `mysql`

The `tags` column holds `'java,sql,kafka'`, so you search with `LIKE '%sql%'`, and that matches `mysql` too. A column group like `phone1, phone2, phone3` gets stuck in a similar way: a fourth number needs an `ALTER TABLE`.

1NF asks for one value per cell. Move tags to a join table `post_tag` and phone numbers to a child table `user_phone(user_id, phone)`.

## 2. The product name sits on every order line

`order_items(order_id, product_id, product_name, qty)` has the composite key `(order_id, product_id)`. You need both key columns to know `qty`, but `product_id` alone gives you `product_name`.

A column that depends on half the key violates 2NF. Move `product_name` to `product`. A table with a single-column key can't have this problem.

## 3. Renaming a department and missing one employee

In `employee(id, dept_id, dept_name)`, `dept_name` follows `dept_id` and only reaches `id` through it. With 200 people in the department, a rename means 200 updates; miss one row and the department has two names. 3NF removes this transitive dependency: keep the name in a `department` table.

To remember all three, there is a line: "the key, the whole key, and nothing but the key".

## Follow-up questions

- **Does normalization slow things down?** Reads need more JOINs, writes are compact and consistent. OLTP usually stops at 3NF.
- **Where does a student's course rating go?** In the join table `user_course`, because it depends on the user and course pair.
- **Trap:** Seeing a product name repeated across rows and calling it a 1NF violation is wrong. Each cell still holds one value; what's broken is 2NF or 3NF.
