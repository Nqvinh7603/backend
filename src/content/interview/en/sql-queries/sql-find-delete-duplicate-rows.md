---
title: "How do you find and delete duplicate rows, keep one, and prevent duplicates afterwards?"
level: mid
access: pro
order: 190
tags: [sql-interview, data-cleanup, constraints]
posts: [bai-tap-sql-join-group-by]
related: [window-function-vs-group-by, database-constraints-vs-app-validation, add-index-on-large-production-table]
---

## Short answer

Find them with `GROUP BY` on the columns that define "duplicate" plus `HAVING COUNT(*) > 1`. Delete with `ROW_NUMBER() OVER (PARTITION BY those_columns ORDER BY id)` and remove rows where `rn > 1`, keeping the oldest. Then add a `UNIQUE` constraint so the database blocks duplicates for good, and handle violations in the application.

## Deep dive

```sql
-- 1. Find
SELECT email, COUNT(*) FROM users GROUP BY email HAVING COUNT(*) > 1;

-- 2. Delete, keep the smallest id (PostgreSQL)
DELETE FROM users u
USING (SELECT id, ROW_NUMBER() OVER (PARTITION BY lower(email) ORDER BY id) AS rn
       FROM users) d
WHERE u.id = d.id AND d.rn > 1;

-- 3. Prevent
CREATE UNIQUE INDEX CONCURRENTLY uq_users_email ON users (lower(email));
```

MySQL won't let a `DELETE` reference the same table directly in a subquery; use `DELETE u FROM users u JOIN (...) d ON ...` with a derived table.

**In production:**

- Agree on what "duplicate" means first: case, whitespace, keep the oldest or the most complete row.
- Duplicates may have child rows (orders of a duplicate user): *merge* by re-pointing child FKs to the surviving row, then delete.
- Large tables: delete in batches of a few thousand rows per transaction, and back up the list of deleted ids.
- Create the unique index **after** cleanup or it fails; use `CONCURRENTLY` to avoid blocking writes. New duplicates can slip in between cleanup and index creation — rerun the cleanup or guard temporarily in the app.
- In the application, use `INSERT ... ON CONFLICT DO NOTHING/UPDATE` (MySQL: `ON DUPLICATE KEY UPDATE`) instead of check-then-insert.

## Tips & follow-ups

- Follow-up: "Why were there duplicates in the first place?" → check-then-insert races, non-idempotent retries.
- Mentioning merging child rows before deleting is a senior point.
- A self-join `a.id > b.id` also works but is slow for large groups.
- **Common misconception:** cleaning up once is enough — without a `UNIQUE` constraint the duplicates come back.
