---
title: "What are DDL, DML, DCL and TCL? How do DELETE, TRUNCATE and DROP differ?"
level: junior
access: free
order: 10
tags: [sql-basics, ddl]
posts: [database, bai-tap-sql-e-learning]
related: [primary-key-vs-unique-key, database-constraints-vs-app-validation]
---

## Short answer

SQL splits into DDL (structure: `CREATE`, `ALTER`, `DROP`, `TRUNCATE`), DML (data: `SELECT`, `INSERT`, `UPDATE`, `DELETE`), DCL (permissions: `GRANT`, `REVOKE`) and TCL (transactions: `COMMIT`, `ROLLBACK`, `SAVEPOINT`). `DELETE` removes rows matching a condition, `TRUNCATE` empties the table but keeps it, `DROP` removes the table itself.

## Deep dive

Why a database instead of writing files yourself: you get declarative queries (SQL), indexes, integrity constraints, ACID transactions, concurrency control and crash recovery for free. Rebuilding that on top of files means writing a bad database.

| | `DELETE` | `TRUNCATE` | `DROP` |
|---|---|---|---|
| Kind | DML | DDL | DDL |
| `WHERE` | Yes | No | No |
| Mechanism | Row by row, logs every row, fires triggers | Deallocates pages/files, very fast | Removes structure, indexes, grants |
| Rollback | Yes | PostgreSQL: yes (transactional DDL). MySQL: no, implicit commit | Same as `TRUNCATE` |
| Auto-increment | Kept | Reset | Gone |
| Referenced by FK | Checked per row | MySQL refuses; PostgreSQL needs `CASCADE` | Needs `CASCADE` |

A full-table `DELETE` on 100 million rows produces huge undo/WAL volume, holds locks for a long time and leaves bloat; if you want everything gone, `TRUNCATE` is better. For deleting a large subset, delete in batches (`LIMIT 10_000` per loop) or partition by time and drop partitions.

Naming a column after a keyword (`order`, `user`, `group`) forces quoting everywhere (`"order"` or `` `order` ``), which easily breaks ORMs and hand-written queries; pick something like `sort_order`.

## Tips & follow-ups

- Follow-up: "How do you delete 50 million old rows in production?" → batch deletes off-peak, or time partitioning plus dropping partitions.
- Mentioning the PostgreSQL vs MySQL difference in transactional DDL scores points.
- `TRUNCATE` does not fire per-row `ON DELETE` triggers.
- **Common misconception:** `TRUNCATE` is just a "faster `DELETE`" that can always be rolled back — in MySQL it commits implicitly and cannot be.
