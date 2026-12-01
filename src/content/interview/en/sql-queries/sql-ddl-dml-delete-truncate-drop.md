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
---

## Short answer

SQL has four groups: **DDL** (structure), **DML** (data), **DCL** (permissions), **TCL** (transactions). `DELETE` removes **rows matching a condition**, `TRUNCATE` **empties the table but keeps it**, `DROP` **removes the whole table**.

```mermaid
flowchart TD
  S["SQL statement"] --> A["DDL: structure<br/>CREATE, ALTER, DROP, TRUNCATE"]
  S --> B["DML: data<br/>SELECT, INSERT, UPDATE, DELETE"]
  S --> C["DCL: permissions<br/>GRANT, REVOKE"]
  S --> D["TCL: transactions<br/>COMMIT, ROLLBACK, SAVEPOINT"]
```

**3 points to say:**

1. **DDL** structure, **DML** data, **DCL** permissions, **TCL** transactions; `TRUNCATE` is **DDL**.
2. **`DELETE`** goes row by row, takes `WHERE`, fires triggers; **`TRUNCATE`** empties fast (cannot be rolled back in MySQL); **`DROP`** removes the table.
3. Deleting a lot: **in batches** or **drop a partition**, never one giant `DELETE`.

## 1. How do the three deletes differ?

| Aspect | `DELETE` | `TRUNCATE` | `DROP` |
|---|---|---|---|
| Group | DML | DDL | DDL |
| `WHERE` | Yes | No | No |
| Mechanism | Row by row, logs each row, fires triggers | Drops whole pages/files, very fast | Removes structure, indexes, grants |
| Rollback | Yes | PostgreSQL: yes. MySQL: no (implicit commit) | Like `TRUNCATE` |
| Auto-increment | Kept | MySQL: reset. PostgreSQL: sequence kept unless `RESTART IDENTITY` | Gone |
| Referenced by an FK | Checks each row | MySQL refuses; PostgreSQL needs `CASCADE` | Needs `CASCADE` |

## 2. Is `DELETE` on 100 million rows a problem?

Yes. It produces **huge undo/WAL**, holds locks for a long time and leaves **bloat**.

- Deleting everything: use `TRUNCATE`.
- Deleting a large part: **delete in batches** (e.g. 10,000 rows per round), or design **partitions** so you can `DROP PARTITION`.

## 3. Why not just write data to files?

A database gives you for free: declarative queries (SQL), **indexes**, integrity constraints, **ACID** transactions, concurrency control, crash recovery. Rebuilding that on files means writing a bad database yourself.

## Follow-up questions

- **How do you delete 50 million old rows in production?** In batches, off-peak; better, partition by time and drop partitions.
- **Does `TRUNCATE` fire `ON DELETE` triggers?** Not row-level ones.
- **Can you name a column `order` or `user`?** You must quote it everywhere, which breaks easily in ORMs; pick another name like `sort_order`.
- **Trap:** "`TRUNCATE` is a faster `DELETE` and can always be rolled back." In MySQL it commits implicitly.
