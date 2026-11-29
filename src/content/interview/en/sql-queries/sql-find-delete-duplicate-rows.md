---
title: "How do you find and delete duplicate rows, keep one, and prevent duplicates afterwards?"
level: mid
access: pro
order: 350
subtopic: window-cte-classics
tags: [sql-interview, data-cleanup, constraints]
posts: [bai-tap-sql-join-group-by]
related: [window-function-vs-group-by, database-constraints-vs-app-validation, add-index-on-large-production-table]
---

## Short answer

**Find** them with `GROUP BY` on the columns that define "duplicate" and `HAVING COUNT(*) > 1`. **Delete** them with `ROW_NUMBER() OVER (PARTITION BY ... ORDER BY id)`, removing rows with `rn > 1`. Then **add `UNIQUE`** so the database blocks duplicates for good.

## 1. What do the three steps look like?

```sql
-- 1. Find
SELECT email, COUNT(*) FROM users GROUP BY email HAVING COUNT(*) > 1;

-- 2. Delete, keep the smallest id (PostgreSQL)
DELETE FROM users u
USING (SELECT id, ROW_NUMBER() OVER (PARTITION BY lower(email) ORDER BY id) AS rn
       FROM users) d
WHERE u.id = d.id AND d.rn > 1;

-- 3. Prevent it later
CREATE UNIQUE INDEX CONCURRENTLY uq_users_email ON users (lower(email));
```

MySQL won't let a `DELETE` read its own table in a direct subquery; use `DELETE u FROM users u JOIN (...) d ON ...`.

## 2. What needs care in production?

- **Agree on "duplicate" with the business**: case, whitespace; keep the oldest row or the most complete one.
- **Merge child tables first**: orders of a duplicate user must have their FK moved to the kept row before you delete.
- **Delete in batches** of a few thousand rows per transaction; save the list of deleted ids.
- **Create the unique index after cleaning**, with `CONCURRENTLY`. If new duplicates slip in between, clean again or block them in the app temporarily.

## 3. How should the app write to avoid duplicates?

Use an **upsert** instead of check-then-insert:

```sql
INSERT INTO users (email) VALUES (?) ON CONFLICT DO NOTHING;   -- PostgreSQL
-- MySQL: INSERT ... ON DUPLICATE KEY UPDATE ...
```

## Summary

- Find: `GROUP BY ... HAVING COUNT(*) > 1`.
- Delete: `ROW_NUMBER()`, then drop `rn > 1`.
- Merge child tables before deleting.
- Add `UNIQUE` after cleaning, using `CONCURRENTLY`.
- The app uses `ON CONFLICT`, not check-then-insert.

## Follow-up questions

- **Why were there duplicates in the first place?** A check-then-insert race, or non-idempotent retries.
- **Does a self-join on `a.id > b.id` work?** Yes, but it's slow for large groups.
- **Trap:** "Once cleaned, it's done." Without `UNIQUE` the duplicates come back.
