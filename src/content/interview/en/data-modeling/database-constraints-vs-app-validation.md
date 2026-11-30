---
title: "If Java already validates input, do you still need NOT NULL, CHECK, FK and UNIQUE in the database?"
level: mid
access: free
order: 140
subtopic: schema-basics
tags: [constraints, data-integrity]
posts: [database-bai-tap-thu-vien, database-erd-join-group-by, bai-tap-sql-e-learning]
related: [primary-key-vs-unique-key, why-index-not-used-sargable-query, sql-ddl-dml-delete-truncate-drop, check-then-act-race-get-or-create]
---

## Short answer

**Yes.** Java validation protects **one entry point**; a database constraint protects the data from **every entry point**: other services, migration scripts, manual fixes, and above all **race conditions** between two concurrent requests. Only the database can enforce an invariant **atomically**.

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

## Summary

- Java validation gives friendly errors; DB constraints give real invariants.
- Race conditions can only be stopped by constraints.
- PostgreSQL: partial unique index; MySQL: generated column + unique.
- `CASCADE` only within one aggregate.
- Constraints are far cheaper than cleaning up dirty data.

## Follow-up questions

- **How do you report the error to the user?** Catch `DataIntegrityViolationException` and return a friendly 409, instead of check-then-insert.
- **Drop FKs for speed?** Only in very large/sharded systems, compensated by reconciliation jobs.
- **Trap:** "Check-then-insert inside `@Transactional` is enough." Under READ COMMITTED both transactions still see "none".
