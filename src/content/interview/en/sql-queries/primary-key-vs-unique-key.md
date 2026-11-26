---
title: "How does a primary key differ from a unique key, and a key from an index?"
level: junior
access: free
order: 30
tags: [keys, constraints, index]
posts: [index-ben-trong-b-tree-clustered-heap, database]
related: [database-constraints-vs-app-validation, clustered-index-vs-heap-table, uuid-vs-auto-increment-primary-key]
---

## Short answer

A primary key uniquely identifies each row: exactly one per table, never NULL. A unique key also prevents duplicates, but a table can have many and the columns may be NULL. A key is a logical constraint (a rule about data), an index is a physical structure for fast lookup; databases usually enforce PK/unique constraints with a unique index.

## Deep dive

| | Primary key | Unique key |
|---|---|---|
| Count | 1 per table | Many |
| NULL | No | Yes (usually many NULLs) |
| Role | Target of foreign keys, row identity | Business key: email, order code |
| InnoDB | The clustered index, rows stored in PK order | Secondary index |

**NULL in unique indexes:** per the SQL standard `NULL` is not equal to `NULL`, so both PostgreSQL and MySQL allow many rows with `email IS NULL` despite `UNIQUE(email)`. PostgreSQL 15+ offers `UNIQUE NULLS NOT DISTINCT` if you want only one NULL. SQL Server does the opposite and allows a single NULL.

**Key vs index:** a foreign key is a constraint but does *not* create an index in PostgreSQL (MySQL InnoDB does create one). Conversely you can create a plain index that enforces nothing. Don't conflate the two.

In practice use a **surrogate key** (`bigint` identity or UUIDv7) as the PK and put `UNIQUE` on the **natural key** (email, tax id): stable when business rules change, and still duplicate-proof.

```sql
CREATE TABLE users (
  id    bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  email text NOT NULL UNIQUE
);
```

## Tips & follow-ups

- Follow-up: "When do you use a composite primary key?" → join tables for N–M such as `(user_id, course_id)`.
- Senior angle: in InnoDB the PK determines physical row layout, so keep it short and increasing.
- Mentioning `NULLS NOT DISTINCT` shows you follow recent PostgreSQL.
- **Common misconception:** foreign keys always come with an index — PostgreSQL doesn't create one, and a missing FK index slows joins and parent deletes.
