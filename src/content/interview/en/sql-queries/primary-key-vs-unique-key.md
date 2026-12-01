---
title: "How does a primary key differ from a unique key, and a key from an index?"
level: junior
access: free
order: 120
subtopic: sql-basics
tags: [keys, constraints, index]
posts: [index-ben-trong-b-tree-clustered-heap, database]
related: [database-constraints-vs-app-validation, clustered-index-vs-heap-table, uuid-vs-auto-increment-primary-key]
quiz:
  question: "PostgreSQL, the `email` column has a `UNIQUE` constraint (default). What happens if you insert two rows with a NULL `email`?"
  options:
    - "Duplicate key error, because the two NULLs count as equal"
    - "Error, because a `UNIQUE` column becomes `NOT NULL` automatically"
    - "The second row is silently skipped"
    - "Both rows insert, because NULL is not equal to NULL"
  answer: 3
  why: "A unique key allows many NULLs because NULLs do not compare equal; PostgreSQL 15+ adds `NULLS NOT DISTINCT` to block that. Only a primary key forces `NOT NULL`."
---

## Short answer

A **primary key** identifies each row: **exactly one** per table, **never NULL**. A **unique key** also blocks duplicates, but a table can have **many**, and the columns **may be NULL**. A key is a **rule about data**; an index is a **structure for fast lookup**.

```mermaid
flowchart TD
  PK["Primary key<br/>one, not NULL"] -->|"implemented by"| UI["Unique index"]
  UK["Unique key<br/>many, NULL allowed"] -->|"implemented by"| UI
  FK["Child foreign key"] -->|"points to"| PK
```

**3 points to say:**

1. **PK**: one, not NULL, identifies the row, target of FKs; **unique**: many, NULL allowed, blocks duplicate business keys.
2. Unique allows **multiple NULLs** (PostgreSQL 15+ has `NULLS NOT DISTINCT`); a key is a **constraint**, an index is a **structure**.
3. Use a **surrogate PK + unique on the natural key**; in PostgreSQL an FK **gets no index automatically**.

## 1. How do they differ?

| Aspect | Primary key | Unique key |
|---|---|---|
| How many | 1 per table | Many |
| NULL | No | Yes (usually many NULLs) |
| Role | Target of foreign keys, row identity | Business key: email, order code |
| InnoDB | Clustered index, rows stored by PK | Secondary index |

## 2. Does unique allow multiple NULLs?

In standard SQL **`NULL` is not equal to `NULL`**, so PostgreSQL and MySQL allow many rows with `email IS NULL` despite `UNIQUE(email)`.

- PostgreSQL 15+: `UNIQUE NULLS NOT DISTINCT` if you want only one NULL.
- SQL Server is the opposite: unique allows **one** NULL.

## 3. Are keys and indexes the same thing?

**No.** A foreign key is a constraint, but PostgreSQL **doesn't create an index** for it (InnoDB does). Conversely, a plain index constrains nothing.

## 4. How should you pick a PK?

A **surrogate key** (`bigint` identity or UUIDv7) as the PK, and `UNIQUE` on the **natural key** (email, tax ID). The PK stays stable when the business changes, and uniqueness is still enforced.

```sql
CREATE TABLE users (
  id    bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  email text NOT NULL UNIQUE
);
```

## Follow-up questions

- **When do you use a composite primary key?** Many-to-many join tables like `(user_id, course_id)`.
- **Why should an InnoDB PK be short and increasing?** It decides how rows are stored and sits in every secondary index.
- **What is a foreign key?** A column pointing to another table's PK (or unique key), e.g. `orders.user_id REFERENCES users(id)`: the DB blocks orders for non-existent users and blocks deleting a user who still has orders (unless you declare `ON DELETE`).
- **Trap:** "Foreign keys always come with an index." PostgreSQL doesn't create one; an unindexed FK column makes joins and parent deletes slow.
