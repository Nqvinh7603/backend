---
title: "If Java already validates input, do you still need NOT NULL, CHECK, FK and UNIQUE in the database?"
level: mid
access: free
order: 140
subtopic: schema-basics
tags: [constraints, data-integrity]
posts: [database-bai-tap-thu-vien, database-erd-join-group-by, bai-tap-sql-e-learning]
related: [primary-key-vs-unique-key, why-index-not-used-sargable-query, sql-ddl-dml-delete-truncate-drop, check-then-act-race-get-or-create]
quiz:
  question: "A service checks `existsByEmail` before inserting a user. Two requests with the same email arrive at once and the DB has no `UNIQUE`. Result?"
  options:
    - "Only one succeeds because existence was checked before the insert"
    - "Default `@Transactional` runs the two requests one after another, so no duplicate"
    - "JPA detects the duplicate email in the persistence context and throws"
    - "Both can pass the check and insert duplicates; only a DB `UNIQUE` can stop it"
  answer: 3
  why: "Check-then-insert has a gap between checking and writing; both requests see no row. A default transaction does not serialize this; only a constraint blocks it atomically."
---

## Short answer

**Yes.** Java validation protects **one entry point**; DB constraints protect **every entry point** and are the only thing that stops a **race condition** **atomically**.

```mermaid
sequenceDiagram
  participant A as Request A
  participant B as Request B
  participant DB as Database
  A->>DB: email exists? no
  B->>DB: email exists? no
  A->>DB: INSERT ok
  B->>DB: INSERT rejected by UNIQUE
```

**3 points to say:**

1. Java validation gives **friendly errors**; DB constraints keep **real invariants** against other services, scripts and manual fixes.
2. **Check-then-insert** breaks under concurrency; only a **constraint** stops it.
3. PostgreSQL has **partial unique indexes**, MySQL uses a generated column + unique; **`CASCADE`** only inside one aggregate.

## 1. How does check-then-insert break?

Rule: "a book has at most one open loan". Two parallel requests both check "none yet" and both insert, so you get two loans. Details in [check-then-act and get-or-create](/en/interview/transactions/check-then-act-race-get-or-create/). A constraint blocks it completely:

```sql
-- PostgreSQL: partial unique index
CREATE UNIQUE INDEX uq_open_loan ON loan(book_id) WHERE returned_at IS NULL;
```

## 2. MySQL has no partial indexes, so what then?

Use a **generated column** plus unique, exploiting the fact that unique allows many NULLs:

```sql
open_flag TINYINT AS (IF(returned_at IS NULL, 1, NULL)),
UNIQUE (book_id, open_flag)
```

## 3. How do you store a status?

| Approach | Good when |
|---|---|
| `varchar` + `CHECK (status IN (...))` | Simple; adding a value only changes the constraint |
| `ENUM` (MySQL) | Compact, but reordering/removing values needs `ALTER TABLE` |
| Reference table + FK | The status has attributes (display name, order) or users manage it |

## 4. When do you use `ON DELETE CASCADE`?

- **Use it** when a child is meaningless without its parent and they're one aggregate: `order → order_item`.
- **Don't** for important business data (`user → payment`): use `RESTRICT` to avoid chain deletes.

## Follow-up questions

- **How do you report the error to the user?** Catch `DataIntegrityViolationException` and return a friendly 409, instead of check-then-insert.
- **Drop FKs for speed?** Only in very large/sharded systems, compensated by reconciliation jobs.
- **Trap:** "Check-then-insert inside `@Transactional` is enough." Under READ COMMITTED both transactions still see "none".
