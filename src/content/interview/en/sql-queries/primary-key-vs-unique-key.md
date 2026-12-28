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

A primary key identifies rows: at most one per table, never NULL. A unique key also blocks duplicates, but a table can have several and the column may be NULL. A key is a data constraint; an index is a structure for fast lookup.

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

## 1. `id` as the primary key, `UNIQUE` on `email`

Two columns in this `users` table must not repeat, yet only `id` is the primary key:

```sql
CREATE TABLE users (
  id    bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  email text NOT NULL UNIQUE
);
```

`email` is a natural key: it means something outside the database, so one day a user will change it. If it were the primary key, every table pointing to it would have to change too. `id` is a surrogate key that only identifies the row, so nothing ever forces an update. Pick an auto-increment `bigint` or a UUIDv7 as the primary key and put `UNIQUE` on things like email or tax ID.

## 2. A `UNIQUE` column accepts many NULL rows

Drop `NOT NULL` from `email`, insert two rows without an email, and PostgreSQL takes both. SQL does not treat NULL as equal to NULL, so the rows don't count as duplicates. Since PostgreSQL 15 you can write `UNIQUE NULLS NOT DISTINCT` to allow only one NULL row.

## 3. The database checks keys with a unique index

When you declare a primary or unique key, PostgreSQL creates a unique index and uses it to look for duplicates on every write. An ordinary index only speeds up lookups and lets values repeat.

## Follow-up questions

- **When do you use a composite primary key?** In a many-to-many link table, for example `(user_id, course_id)`.
- **What is a foreign key?** A column pointing to another table's primary key (or unique key). `orders.user_id REFERENCES users(id)` blocks orders for users that don't exist.
- **Trap:** Many people believe a foreign key comes with an index. PostgreSQL doesn't create one, so deleting a user scans the whole `orders` table.
