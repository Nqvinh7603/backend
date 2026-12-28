---
title: "What are DDL, DML, DCL and TCL? How do DELETE, TRUNCATE and DROP differ?"
level: junior
access: free
order: 110
subtopic: sql-basics
tags: [sql-basics, ddl]
posts: [database, bai-tap-sql-e-learning]
related: [primary-key-vs-unique-key, database-constraints-vs-app-validation]
quiz:
  question: "You need to wipe all data from a log table, keep the table structure, as fast as possible. Which command fits, and which group is it in?"
  options:
    - "`TRUNCATE`, a DDL command"
    - "`TRUNCATE`, a DML command"
    - "`DELETE` without `WHERE`, a DDL command"
    - "`DROP TABLE`, a DDL command"
  answer: 0
  why: "`TRUNCATE` wipes the data but keeps the table, is fast because it does not delete row by row, and is classed as DDL. `DELETE` is DML and deletes row by row, so it is slow; `DROP` removes the table itself."
  wrong:
    - "Right command, but `TRUNCATE` is classed as DDL: it releases the data storage instead of processing rows one by one."
    - "`DELETE` is DML, and it removes rows one by one, so it is slow on a large log table."
    - "`DROP TABLE` removes the table structure too, which the task says to keep."
---

## Short answer

DDL defines tables, DML reads and writes data, DCL handles permissions, TCL controls transactions. `DELETE` removes row by row, `TRUNCATE` empties the table but keeps it, `DROP` removes the table itself.

```mermaid
flowchart TD
  S["SQL statement"] --> A["DDL: structure<br/>CREATE, ALTER, DROP, TRUNCATE"]
  S --> B["DML: data<br/>SELECT, INSERT, UPDATE, DELETE"]
  S --> C["DCL: permissions<br/>GRANT, REVOKE"]
  S --> D["TCL: transactions<br/>COMMIT, ROLLBACK, SAVEPOINT"]
```

**3 points to say:**

1. `TRUNCATE` is DDL and fast.
2. `DELETE` has `WHERE` and fires triggers.
3. Delete large volumes in batches.

## 1. `DELETE`, `TRUNCATE` and `DROP` on the same `access_log` table

Say `access_log` is full of test data and has to be cleared before launch. `DELETE FROM access_log` does it, but the database marks and logs every row, so the bigger the table the longer it takes. `TRUNCATE access_log` releases the data storage at once and finishes very quickly, with columns, indexes and permissions intact. `DROP TABLE access_log` removes the table too, and the next `INSERT` fails.

Here `TRUNCATE` is the right pick. To remove only part of the data you need `DELETE`, since the other two take no `WHERE`. `TRUNCATE` is also refused when another table has a foreign key pointing to this one.

## 2. `TRUNCATE` can be rolled back on PostgreSQL but not on MySQL

PostgreSQL lets DDL run inside a transaction, so after a `TRUNCATE` or `DROP` a `ROLLBACK` brings everything back. MySQL and Oracle commit implicitly on both commands, and a later `ROLLBACK` recovers nothing. `DELETE` can be rolled back on all three.

## 3. Deleting old logs from a 100-million-row table in batches

One `DELETE` over tens of millions of rows writes a huge amount of log, holds its locks until commit and leaves the table bloated. Split it up, one transaction per batch:

```sql
-- PostgreSQL: repeat until it deletes 0 rows
DELETE FROM access_log
WHERE id IN (SELECT id FROM access_log
             WHERE created_at < DATE '2026-01-01' LIMIT 10000);
```

If this happens every month, partition by month and `DROP` the old partition, which is far lighter.

## Follow-up questions

- **Does `TRUNCATE` fire `ON DELETE` triggers?** No, because it doesn't process individual rows.
- **Can you name a column `order`?** Yes, if you put it in double quotes every time (backticks in MySQL), which is easy to forget. `sort_order` saves the trouble.
- **Trap:** Treating `TRUNCATE` as a fast `DELETE`. On MySQL it also commits whatever the transaction had changed before it.
