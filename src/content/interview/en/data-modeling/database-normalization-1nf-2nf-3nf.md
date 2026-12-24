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

**Normalization** splits tables so **each fact is stored only once**, so inserts, updates and deletes don't make data contradict itself.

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

## 1. What's the easy way to remember it?

Like a contact list: write the company name on every person and a company rename means a hundred edits; write it once in a company table and it's one edit.

Every column depends on **"the key, the whole key, and nothing but the key"**.

## 2. What does a 1NF violation look like?

A column `tags = 'java,sql,kafka'` or a column group `phone1, phone2, phone3`.
- `LIKE '%sql%'` also matches `mysql`, and you can't index each tag.
- A fourth number needs an `ALTER TABLE`.

Fix: a child table `user_phone(user_id, phone)` or a join table `post_tag`.

## 3. 2NF and 3NF violations?

- **2NF** only happens with a **composite key**. `order_items(order_id, product_id, product_name, qty)`: `product_name` depends only on `product_id`, part of the key; move it to `product`.
- **3NF**: `employee(id, dept_id, dept_name)`: `dept_name` depends on `dept_id`, not directly on `id`. Renaming a department means editing thousands of rows; miss one and data contradicts itself.

Data repeated across rows signals a 2NF/3NF violation, **not 1NF**.

## Follow-up questions

- **Does normalization slow things down?** Reads need more JOINs, but writes are compact and consistent. OLTP usually stops at 3NF.
- **Where does a student's course rating go?** In the join table `user_course`, because it depends on the (user, course) pair.
- **Trap:** "PostgreSQL has arrays, so a list in one column is fine." Technically yes, but you lose FKs; it only suits simple tags.
