---
title: "How do you find and delete duplicate rows, keep one, and prevent duplicates afterwards?"
level: mid
access: pro
order: 350
subtopic: window-cte-classics
tags: [sql-interview, data-cleanup, constraints]
posts: [bai-tap-sql-join-group-by]
related: [window-function-vs-group-by, database-constraints-vs-app-validation, add-index-on-large-production-table]
quiz:
  question: "Delete duplicate rows by `email`, keeping the row with the smallest `id`. Which approach is correct?"
  options:
    - "`SELECT DISTINCT email` and overwrite the whole table"
    - "`GROUP BY email HAVING COUNT(*) > 1`, then delete every row in those groups"
    - "`ROW_NUMBER() OVER (PARTITION BY email ORDER BY id)`, delete rows with `rn > 1`"
    - "Add `UNIQUE(email)`; the database deletes the duplicates itself"
  answer: 2
  why: "`ROW_NUMBER` numbers rows within each email group, the smallest `id` gets 1, so deleting `rn > 1` keeps exactly one row. Deleting whole `HAVING` groups also removes the row you wanted; adding `UNIQUE` while duplicates exist fails instead of cleaning up."
---

## Short answer

**Find** them with `GROUP BY` on the columns that define "duplicate" plus `HAVING COUNT(*) > 1`. **Delete** with `ROW_NUMBER() OVER (PARTITION BY ... ORDER BY id)`, removing rows where `rn > 1`. Then **add `UNIQUE`** so the database blocks duplicates for good.

```mermaid
flowchart TD
  F["Find: GROUP BY<br/>HAVING COUNT(*) > 1"] --> G["Repoint child rows<br/>to the kept row"]
  G --> D["Delete: ROW_NUMBER<br/>drop rn > 1"]
  D --> U["Add UNIQUE<br/>CONCURRENTLY"]
  U --> A["App writes with<br/>ON CONFLICT"]
```

**3 points to say:**

1. **Find** with `GROUP BY ... HAVING COUNT(*) > 1`; **delete** with `ROW_NUMBER()` and drop `rn > 1`.
2. In production: **merge child rows first**, then **add `UNIQUE`** with `CONCURRENTLY`.
3. The app uses **`ON CONFLICT`**, not check-then-insert.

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

## Follow-up questions

- **Why were there duplicates in the first place?** A check-then-insert race, or non-idempotent retries.
- **Does a self-join on `a.id > b.id` work?** Yes, but it's slow for large groups.
- **Trap:** "Once cleaned, it's done." Without `UNIQUE` the duplicates come back.
