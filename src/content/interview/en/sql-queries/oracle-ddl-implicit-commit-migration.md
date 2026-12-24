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

In Oracle **every DDL statement runs a `COMMIT` before and after itself**. If the script fails at the third statement, the first two are already permanent. The way to live with it: **one DDL statement per migration file**.

```mermaid
flowchart TD
  A["UPDATE 1,000 rows"] --> B["ALTER TABLE<br/>commits before and after"] --> C["CREATE INDEX<br/>fails"] --> D["Nothing left<br/>to roll back"]
```

**3 points to say:**

1. DDL also commits the open DML before it.
2. One DDL statement per migration file.
3. After a failure, clean up by hand, then `flyway repair`.

## 1. When does the hidden commit happen?

```sql
UPDATE account SET status = 'ACTIVE';              -- not committed yet
ALTER TABLE account ADD (tier VARCHAR2(10 CHAR));  -- commits the UPDATE, runs, commits again
ROLLBACK;                                          -- brings nothing back
```

If the DDL is valid but fails when it runs (the column exists, the index name is taken), the commit before it has still happened. `TRUNCATE` is DDL too: once it runs, the rows are gone.

## 2. Flyway stops halfway. What now?

Flyway marks the migration as **failed** and refuses to go on.

1. See which statements ran and undo the leftovers by hand: `DROP COLUMN`, `DROP INDEX`.
2. `flyway repair` removes the failed row from the history table.
3. Fix the script and run `migrate` again.

`repair` only fixes the history table. Tables, columns and indexes already created stay where they are.

## 3. How do you write scripts that hurt less?

- **One file, one DDL statement.** If it fails, you know only that statement is unfinished.
- **Put DML in its own file.** A failed data fix can still roll back.
- **Make it safe to run twice.** Oracle 23ai has `CREATE TABLE IF NOT EXISTS`. On older versions check `user_tables` and `user_tab_columns` first.

## Follow-up questions

- **What about PostgreSQL and MySQL?** PostgreSQL puts DDL in the transaction, so a failure drops everything, except a few statements such as `CREATE INDEX CONCURRENTLY`. MySQL commits implicitly like Oracle.
- **How do you change a column while the old version is still running?** Add the new column, write both, move the reads, then drop the old one. One deploy per step.
- **Trap:** "There is a `@Transactional` around it, so it is safe." Calling `TRUNCATE` in that method commits everything written before it.
