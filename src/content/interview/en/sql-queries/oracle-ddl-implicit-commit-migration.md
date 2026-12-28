---
title: "An Oracle migration fails halfway: why is there no rollback, and how do you write the script?"
level: mid
access: pro
order: 750
subtopic: oracle
tags: [oracle, flyway, migration, transaction]
posts: [transaction-gay-hai-va-cach-tim, database-phan-3]
related: [online-ddl-schema-migration-production, sql-ddl-dml-delete-truncate-drop, oracle-varchar2-byte-vs-char]
quiz:
  question: "A Flyway script on Oracle runs `UPDATE` on 1,000 rows, `ALTER TABLE` to add a column, then a `CREATE INDEX` that fails. What is the state of the database?"
  options:
    - "As if nothing ran: the whole script is rolled back"
    - "The 1,000 rows are changed and the new column is there"
    - "The new column is there, the 1,000 rows are back to what they were"
    - "The 1,000 rows are changed, the new column is gone"
  answer: 1
  why: "Every DDL statement commits before and after it runs. `ALTER TABLE` committed the `UPDATE` before it, so when `CREATE INDEX` fails there is nothing left to roll back."
  wrong:
    - "That is PostgreSQL, where DDL is part of the transaction and a failure drops everything. Oracle cannot do that."
    - "`ALTER TABLE` commits whatever is open before it runs, including the `UPDATE`."
    - "DDL also commits when it finishes, so the new column is there to stay."
---

## Short answer

In Oracle every DDL statement runs a `COMMIT` before and after itself. If the third statement fails, the first two are already permanent. So put only one DDL statement in each migration file.

```mermaid
flowchart TD
  A["UPDATE 1,000 rows"] --> B["ALTER TABLE<br/>commits before and after"] --> C["CREATE INDEX<br/>fails"] --> D["Nothing left<br/>to roll back"]
```

**3 points to say:**

1. DDL also commits the open DML.
2. One DDL statement per migration file.
3. Clean up by hand, then `flyway repair`.

## 1. `ALTER TABLE` also commits the `UPDATE` before it

Run these three statements in one session and the final `ROLLBACK` restores nothing:

```sql
UPDATE account SET status = 'ACTIVE';              -- not committed yet
ALTER TABLE account ADD (tier VARCHAR2(10 CHAR));  -- commits the UPDATE, runs, commits again
ROLLBACK;                                          -- brings nothing back
```

A DDL statement that is valid but fails when it runs, because the column exists or the index name is taken, still commits what came before it. `TRUNCATE` is DDL as well, so it can't be rolled back.

## 2. Clean up what ran before calling `flyway repair`

Flyway marks the migration as failed in its history table and refuses to go on. From there:

1. See which statements ran and undo them with `DROP COLUMN` or `DROP INDEX`.
2. Run `flyway repair` to remove the failed row from the history table.
3. Fix the script and run `migrate` again.

`repair` doesn't touch the tables, columns and indexes already created. Skip step 1 and the next `migrate` complains that the column exists.

## 3. One file for each DDL statement

When a file with a single DDL statement fails, you know exactly what is unfinished. Keep an `UPDATE` that fixes data in its own file too: with no DDL beside it, it can still roll back.

Scripts should also survive a second run. Oracle 23ai has `CREATE TABLE IF NOT EXISTS`; on older versions, check `user_tables` and `user_tab_columns` before creating anything.

## Follow-up questions

- **What about PostgreSQL and MySQL?** PostgreSQL puts DDL in the transaction, so a failure drops everything, except a few statements such as `CREATE INDEX CONCURRENTLY`. MySQL commits implicitly like Oracle.
- **How do you change a column while the old version is still running?** Add the new column, write both, move the reads, then drop the old one. One deploy per step.
- **Trap:** `@Transactional` doesn't stop the implicit commit. Call `TRUNCATE` in that method and everything written before it is committed; an exception thrown later can't undo it.
