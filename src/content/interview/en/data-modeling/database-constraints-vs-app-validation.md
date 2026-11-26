---
title: "If Java already validates input, do you still need NOT NULL, CHECK, FK and UNIQUE in the database?"
level: mid
access: free
order: 40
tags: [constraints, data-integrity]
posts: [database-bai-tap-thu-vien, database-erd-join-group-by, bai-tap-sql-e-learning]
related: [primary-key-vs-unique-key, why-index-not-used-sargable-query, sql-ddl-dml-delete-truncate-drop]
---

## Short answer

Yes. Java validation protects one entry point; database constraints protect the data from every entry point: other services, migration scripts, manual fixes and, above all, race conditions between concurrent requests. Only the database can enforce an invariant atomically.

## Deep dive

Classic example: "a book can have only one open loan". Java code like `if (!repo.existsOpenLoan(bookId)) save(...)` breaks under concurrency — both requests see "none" and both insert. A constraint fixes it for good:

```sql
-- PostgreSQL: partial unique index
CREATE UNIQUE INDEX uq_open_loan ON loan(book_id) WHERE returned_at IS NULL;

-- Status: CHECK or a lookup table
ALTER TABLE course ADD CONSTRAINT ck_status
  CHECK (status IN ('ACTIVE','INACTIVE'));
```

MySQL has no partial indexes; the workaround is a generated column (`open_flag = IF(returned_at IS NULL, 1, NULL)`) plus `UNIQUE(book_id, open_flag)`, exploiting the fact that unique allows many NULLs.

**Storing status:** `varchar` + `CHECK` is simple and readable; adding a value means changing the constraint. MySQL `ENUM` is compact but reordering or removing values needs an `ALTER TABLE`. A lookup table + FK fits when statuses carry attributes (display name, ordering) or are managed by users.

**ON DELETE CASCADE:** use it only when children are meaningless without the parent and belong to the same aggregate (order → order_item). For important business data (user → payment), use `RESTRICT` to avoid accidental cascading deletes.

The cost of a constraint is small (one index check) compared with cleaning up dirty data later.

## Tips & follow-ups

- Catch `DataIntegrityViolationException` and map it to a friendly 409 instead of check-then-insert.
- Follow-up: "Would you drop FKs for speed?" → only at very large or sharded scale, compensated by reconciliation jobs.
- Java validation is still needed for clear user-facing errors; the two layers complement each other.
- **Common misconception:** "check-then-insert inside `@Transactional` is enough" — under READ COMMITTED both transactions still see "nothing there".
