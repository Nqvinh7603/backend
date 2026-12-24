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

SQL has groups: **DDL** (table structure), **DML** (data), **DCL** (permissions), **TCL** (transactions). `DELETE` removes **row by row**, `TRUNCATE` **empties the data but keeps the table**, `DROP` **removes the whole table**.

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

## 1. How do the three differ?

Like clearing a cupboard: take items out one by one (`DELETE`), empty it but keep the cupboard (`TRUNCATE`), throw out the cupboard itself (`DROP`).

| | `DELETE` | `TRUNCATE` | `DROP` |
|---|---|---|---|
| Group | DML | DDL | DDL |
| `WHERE` | yes | no | no |
| Speed | slow, logs each row | very fast | fast |
| Rollback | yes | PostgreSQL yes; MySQL no | like `TRUNCATE` |

## 2. Is deleting 100 million rows with `DELETE` a problem?

Yes. It produces a huge log, holds locks for a long time and leaves the table bloated.

- To remove everything: use `TRUNCATE`.
- To remove a large part: **delete in batches** (say 10,000 rows per round), or **partition** by time and drop whole partitions.

## Follow-up questions

- **Does `TRUNCATE` fire `ON DELETE` triggers?** It doesn't fire row-level triggers.
- **Can you name columns `order` or `user`?** You'd have to quote them everywhere, which is error-prone; use names like `sort_order`.
- **Trap:** "`TRUNCATE` is a faster `DELETE` and can always be rolled back." On MySQL it commits implicitly.
