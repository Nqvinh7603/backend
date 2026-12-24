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

**Yes.** Java validation protects **one entry point**; database constraints protect **every entry point** and are the only thing that stops two **concurrent** requests from both writing.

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

## 1. How does check-then-insert break?

Like two drivers both seeing one free parking spot and both pulling in: only painted lines (a constraint) settle it.

Two requests both call `existsByEmail`, both see "not there", both insert: a duplicate email. Details in [check-then-act and get-or-create](https://steelreed.com/en/interview/transactions/check-then-act-race-get-or-create/). Manual scripts and other services also write straight to the DB, skipping Java validation.

```sql
-- "a book has at most one open loan" (PostgreSQL)
CREATE UNIQUE INDEX uq_open_loan ON loan(book_id) WHERE returned_at IS NULL;
```

MySQL has no conditional index: use a generated column with a unique key.

## 2. How do you report the error to the user?

Just insert; catch `DataIntegrityViolationException` and return a 409 with a clear message. Keep Java validation to reject malformed data early.

## 3. When do you use `ON DELETE CASCADE`?

- **Use** it when a child row is meaningless without its parent: `order → order_item`.
- **Don't** for important data (`user → payment`): use `RESTRICT` to avoid chain deletes.

## Follow-up questions

- **Drop FKs for speed?** Only in very large or sharded systems, compensated with reconciliation jobs.
- **How do you store a status?** `varchar` + `CHECK (status IN (...))`; if it needs attributes, a lookup table + FK.
- **Trap:** "Check-then-insert inside `@Transactional` is enough." Under READ COMMITTED both transactions still see "not there".
