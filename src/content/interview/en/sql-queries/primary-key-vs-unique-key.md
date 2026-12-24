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
  wrong:
    - "By default a unique constraint treats NULLs as distinct. Reporting a duplicate takes `NULLS NOT DISTINCT`."
    - "Only `PRIMARY KEY` implies `NOT NULL`. A `UNIQUE` column still accepts NULL."
    - "An INSERT either inserts or errors; it skips no row unless you write `ON CONFLICT DO NOTHING`."
---

## Short answer

A **primary key** identifies rows: **exactly one** per table, **never NULL**. A **unique key** also blocks duplicates, but you can have **many** and the column **may be NULL**. A key is a **data rule**; an index is a **lookup structure**.

```mermaid
flowchart TD
  PK["Primary key<br/>one, not NULL"] -->|"implemented by"| UI["Unique index"]
  UK["Unique key<br/>many, NULL allowed"] -->|"implemented by"| UI
  FK["Child foreign key"] -->|"points to"| PK
```



**3 points to say:**

1. PK: one, not NULL; unique: many.
2. Unique allows many NULL rows.
3. PostgreSQL FKs get no automatic index.

## 1. How do they differ?

Like ID papers: your national ID (PK) everyone has, exactly one; an email or phone number (unique) never repeats, but some people don't have one.

| | Primary key | Unique key |
|---|---|---|
| Count | 1 per table | many |
| NULL | no | yes |
| Used for | identifying rows, foreign key target | email, order code |

## 2. Does unique allow several NULLs?

Yes. In standard SQL, NULL doesn't equal NULL, so many rows with `email IS NULL` are valid. PostgreSQL 15+ has `UNIQUE NULLS NOT DISTINCT` if you want only one NULL.

## 3. How should you choose the PK?

Use a **surrogate key** (auto-increment `bigint` or UUIDv7) as the PK, and put `UNIQUE` on the **natural key** (email, tax ID):

```sql
CREATE TABLE users (
  id    bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  email text NOT NULL UNIQUE
);
```

When the business changes (say, emails can change), the PK stays stable.

## Follow-up questions

- **When is a composite primary key used?** Many-to-many link tables like `(user_id, course_id)`.
- **What is a foreign key?** A column pointing to another table's PK, like `orders.user_id REFERENCES users(id)`: the DB blocks orders for users that don't exist.
- **Trap:** "Foreign keys always come with an index." PostgreSQL doesn't create one; without it, joins and parent deletes are slow.
