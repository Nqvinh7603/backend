---
title: "How does MVCC work in InnoDB and PostgreSQL, and when is a read view created?"
level: mid
access: pro
order: 30
tags: [mvcc, innodb, postgresql, vacuum]
posts: [transaction-ben-trong-mvcc-undo-log, transaction-isolation-locking]
related: [isolation-levels-read-anomalies, long-transaction-harm-idle-in-transaction, acid-transaction-properties]
---

## Short answer

MVCC keeps several versions of a row so readers don't block writers and vice versa: each transaction reads from a consistent snapshot. InnoDB updates rows in place and keeps old versions in the undo log; PostgreSQL writes a new tuple per UPDATE, leaving the old one in the table until VACUUM. Under REPEATABLE READ, InnoDB creates the read view at the first consistent SELECT and reuses it for the whole transaction; under READ COMMITTED, each SELECT gets a fresh read view.

## Deep dive

An InnoDB read view records the active transaction ids; each row carries `DB_TRX_ID` and a `DB_ROLL_PTR` pointer into undo. If a version isn't visible, InnoDB walks the undo chain to rebuild an older one.

Why two reads of the same row in MySQL REPEATABLE READ can differ: a plain SELECT is a snapshot read, while `SELECT ... FOR UPDATE`, `UPDATE` and `DELETE` are current reads that see the latest committed version and lock it. After a transaction updates a row itself, it also sees its own version. Mixing snapshot and current reads in one transaction shows you two "worlds".

| | InnoDB | PostgreSQL |
|---|---|---|
| Old versions live in | Undo log | The table heap |
| Cleanup | Purge thread | VACUUM / autovacuum |
| Operational risk | Growing history list length, undo bloat | Table/index bloat, transaction ID wraparound |
| UPDATE | In place | New tuple, all indexes updated (except HOT updates) |

PostgreSQL uses 32-bit transaction ids; VACUUM must "freeze" old tuples. If freezing falls behind (autovacuum blocked by long transactions), the database approaches wraparound and eventually refuses writes to protect data.

## Tips & follow-ups

- Follow-up: why are long transactions dangerous under MVCC? They pin an old snapshot; purge/VACUUM can't clean anything newer.
- Senior angle: update-heavy PG tables need a lower `fillfactor` for HOT updates and per-table autovacuum tuning.
- **Common misconception:** MVCC means no locks. Writes still lock rows; MVCC only lets reads avoid waiting.
