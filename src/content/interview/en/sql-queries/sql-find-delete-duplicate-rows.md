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

**Find** them with `GROUP BY ... HAVING COUNT(*) > 1`. **Delete** with `ROW_NUMBER()` numbering rows inside each group, removing rows with `rn > 1`. Then **add `UNIQUE`** so the database blocks duplicates from now on.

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

## 1. How do you write the three steps?

Like cleaning a phone's contacts: find names saved several times, keep the oldest, then turn on a warning for duplicates.

```sql
-- 1. Find
SELECT lower(email), COUNT(*) FROM users GROUP BY lower(email) HAVING COUNT(*) > 1;
-- 2. Delete, keeping the smallest id (PostgreSQL)
DELETE FROM users u
USING (SELECT id, ROW_NUMBER() OVER (PARTITION BY lower(email) ORDER BY id) AS rn
       FROM users) d
WHERE u.id = d.id AND d.rn > 1;
-- 3. Block it later
CREATE UNIQUE INDEX CONCURRENTLY uq_users_email ON users (lower(email));
```

## 2. What needs care in production?

- **Agree on what "duplicate" means**: case-sensitive or not, whitespace.
- **Merge child rows first**: orders of deleted users must move to the kept row.
- **Delete in batches** of a few thousand rows, and keep a list of deleted ids.

## 3. How should the app write to avoid new duplicates?

Use an **upsert** instead of check-then-insert:

```sql
INSERT INTO users (email) VALUES (?) ON CONFLICT DO NOTHING;   -- MySQL: ON DUPLICATE KEY UPDATE
```

## Follow-up questions

- **Why did duplicates appear?** Two requests both checked "not there yet" and both inserted, or an unsafe retry.
- **Adding `UNIQUE` while duplicates remain?** The command fails rather than cleaning up; clean first.
- **Trap:** "Clean once and you're done." Without `UNIQUE`, duplicates come back.
