---
title: "How does a primary key differ from a unique key, and a key from an index?"
level: junior
access: free
order: 120
subtopic: sql-basics
tags: [keys, constraints, index]
posts: [index-ben-trong-b-tree-clustered-heap, database]
related: [database-constraints-vs-app-validation, clustered-index-vs-heap-table, uuid-vs-auto-increment-primary-key]
---

## Short answer

A **primary key** uniquely identifies each row: **exactly one** per table, **never NULL**. A **unique key** also blocks duplicates, but a table can have **many**, and the columns **may be NULL**. A key is a **rule about data**; an index is a **structure for fast lookup**. Databases usually implement PK/unique with a unique index.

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

## Summary

- PK: one, never NULL, row identity, FK target.
- Unique: many, NULL allowed, blocks duplicate business keys.
- Unique allows many NULLs; PostgreSQL 15+ has `NULLS NOT DISTINCT`.
- Keys are constraints, indexes are structures; PostgreSQL FKs get no automatic index.
- Surrogate PK + unique on the natural key.

## Follow-up questions

- **When do you use a composite primary key?** Many-to-many join tables like `(user_id, course_id)`.
- **Why should an InnoDB PK be short and increasing?** It decides how rows are stored and sits in every secondary index.
- **What is a foreign key?** A column pointing to another table's PK (or unique key), e.g. `orders.user_id REFERENCES users(id)`: the DB blocks orders for non-existent users and blocks deleting a user who still has orders (unless you declare `ON DELETE`).
- **Trap:** "Foreign keys always come with an index." PostgreSQL doesn't create one; an unindexed FK column makes joins and parent deletes slow.
