---
title: "If Java already validates input, do you still need NOT NULL, CHECK, FK and UNIQUE in the database?"
level: mid
access: pro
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
  wrong:
    - "Both requests check at the same moment, both see no such email, and then both insert."
    - "`@Transactional` does not queue requests: each one gets its own transaction, running in parallel on its own connection."
    - "A persistence context belongs to one transaction and tracks entities by id; it cannot see what the other request will insert."
---

## Short answer

Yes. Java validation guards one entry point. Database constraints guard every entry point, including two requests writing at the same moment.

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

1. Java gives friendly errors; the DB enforces the real rule.
2. Check-then-insert breaks under concurrency.
3. `CASCADE` only within one unit of data.

## 1. `UNIQUE` stops duplicates from concurrent requests

Two requests with the same email reach the server almost together. Both call `existsByEmail`, both hear "not there", and both insert. Without `UNIQUE` the table now has two users with one email. [Check-then-act and get-or-create](https://steelreed.com/en/interview/transactions/check-then-act-race-get-or-create/) goes deeper into this gap.

Manual scripts and other services that write straight to the database skip Java validation too. The database can also hold more complex rules:

```sql
-- "a book has at most one open loan" (PostgreSQL)
CREATE UNIQUE INDEX uq_open_loan ON loan(book_id) WHERE returned_at IS NULL;
```

MySQL has no conditional index, so add a generated column and put the unique key on that.

## 2. Turning a constraint error into a 409

Just insert. On a duplicate Spring throws `DataIntegrityViolationException`; catch it and return a 409 with a clear message. The same exception covers `NOT NULL` and FK failures, so check the constraint name before saying "email already used". Keep the Java validation, so a malformed email is rejected before it reaches the database.

## 3. Choosing `ON DELETE CASCADE` or `RESTRICT`

With `ON DELETE CASCADE` on `user → payment`, deleting a user also wipes their payment history. Use `RESTRICT` there so the database blocks the delete. `CASCADE` fits `order → order_item`, where a child row means nothing without its parent.

## Follow-up questions

- **Drop FKs for speed?** Only in very large or sharded systems, and make up for it with reconciliation jobs.
- **How do you store a status?** `varchar` with `CHECK (status IN (...))`. If a status needs its own attributes, use a lookup table and an FK.
- **Trap:** Wrapping the check and the insert in `@Transactional` still lets duplicates in. Under READ COMMITTED, neither transaction sees the other's uncommitted row.
