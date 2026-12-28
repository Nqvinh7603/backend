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
  wrong:
    - "`DISTINCT email` returns only the email column, losing `id` and the rest, so there is no way to tell which row to keep."
    - "The `HAVING` query only finds duplicated emails. Deleting every row in a group also deletes the smallest `id` you wanted."
    - "While duplicates exist, adding `UNIQUE` fails with an error. The database deletes nothing by itself."
---

## Short answer

Find them with `GROUP BY ... HAVING COUNT(*) > 1`. Delete them by numbering each group with `ROW_NUMBER()` and removing rows with `rn > 1`. Then add `UNIQUE` so the database blocks new duplicates.

```mermaid
flowchart TD
  F["Find: GROUP BY<br/>HAVING COUNT(*) > 1"] --> G["Repoint child rows<br/>to the kept row"]
  G --> D["Delete: ROW_NUMBER<br/>drop rn > 1"]
  D --> U["Add UNIQUE<br/>CONCURRENTLY"]
  U --> A["App writes with<br/>ON CONFLICT"]
```

**3 points to say:**

1. Find with `HAVING`, delete with `ROW_NUMBER`.
2. Merge child rows before deleting.
3. Add `UNIQUE`, write with `ON CONFLICT`.

## 1. Number rows with `ROW_NUMBER`, then delete `rn > 1`

`An@x.com` has `id` 7 and `an@x.com` has `id` 12. They share the same `lower(email)`, so they fall in one group: `id` 7 gets number 1 and stays, `id` 12 gets number 2 and is deleted.

```sql
-- 1. Find
SELECT lower(email), COUNT(*) FROM users
WHERE email IS NOT NULL GROUP BY lower(email) HAVING COUNT(*) > 1;
-- 2. Delete, keeping the smallest id (PostgreSQL)
DELETE FROM users u
USING (SELECT id, ROW_NUMBER() OVER (PARTITION BY lower(email) ORDER BY id) AS rn
       FROM users WHERE email IS NOT NULL) d
WHERE u.id = d.id AND d.rn > 1;
-- 3. Block it later
CREATE UNIQUE INDEX CONCURRENTLY uq_users_email ON users (lower(email));
```

The `email IS NOT NULL` condition is required. `PARTITION BY` puts all NULLs in one group, so without it every user with no email is deleted except one.

## 2. Move orders to the kept row before deleting

Orders of user 12 need their `user_id` changed to 7 first. Otherwise the foreign key blocks the delete, or `ON DELETE CASCADE` takes the orders with it. Before any of this, agree with the business side on what counts as a duplicate, for example whether extra spaces matter. On a big table, delete a few thousand rows at a time and keep a copy of what you removed.

## 3. Write with `ON CONFLICT` once the unique index exists

```sql
INSERT INTO users (email) VALUES (?) ON CONFLICT DO NOTHING;   -- MySQL: ON DUPLICATE KEY UPDATE
```

Code that runs a `SELECT` to check and then an `INSERT` leaves a gap between the two, enough for another request to insert the same email. With `ON CONFLICT` the database checks and writes in one statement.

## Follow-up questions

- **Why did duplicates appear in the first place?** Two requests both saw nothing there and both inserted, or a client retried a request that had already succeeded.
- **What if you add `UNIQUE` while duplicates remain?** The command fails. With `CONCURRENTLY` it also leaves an `INVALID` index that you must `DROP` before trying again.
- **Trap:** If you clean up and never add `UNIQUE`, two concurrent requests will create a new duplicate.
