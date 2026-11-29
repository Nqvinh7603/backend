---
title: "How does MVCC work in InnoDB and PostgreSQL, and when is a read view created?"
level: mid
access: pro
order: 130
subtopic: acid-isolation
tags: [mvcc, innodb, postgresql, vacuum]
posts: [transaction-ben-trong-mvcc-undo-log, transaction-isolation-locking]
related: [isolation-levels-read-anomalies, long-transaction-harm-idle-in-transaction, acid-transaction-properties]
---

## Short answer

**MVCC** (multi-version concurrency control) keeps several versions of a row so **readers don't block writers** and vice versa: each transaction reads from a consistent snapshot. **InnoDB** updates rows in place and keeps old versions in the **undo log**; **PostgreSQL** writes a **new tuple** for every UPDATE, and the old one stays in the table until VACUUM. Under REPEATABLE READ, InnoDB creates the **read view at the first SELECT** and keeps it for the whole transaction; under READ COMMITTED, **each SELECT** gets a fresh read view.

## 1. How does InnoDB rebuild old versions?

- A **read view** records the transaction ids active when it was created.
- Each row has **`DB_TRX_ID`** (last writer) and **`DB_ROLL_PTR`** (a pointer into undo).
- A version that isn't "visible yet" is rebuilt by following the undo chain.

## 2. Why can one transaction read two different values for one row?

```sql
-- MySQL, REPEATABLE READ
SELECT balance FROM account WHERE id = 1;             -- 500 (snapshot)
SELECT balance FROM account WHERE id = 1 FOR UPDATE;  -- 300 (current read, latest version)
```

A plain SELECT reads the **snapshot**; `FOR UPDATE`, `UPDATE` and `DELETE` are **current reads**: they read the latest committed version and lock it. Mix the two and you see two "worlds".

## 3. How do InnoDB and PostgreSQL differ?

| Criterion | InnoDB | PostgreSQL |
|---|---|---|
| Old versions live in | The undo log | The table heap itself |
| Cleanup | Purge thread | VACUUM / autovacuum |
| Operational risk | Growing history list, undo bloat | Table/index bloat, transaction ID wraparound |
| UPDATE | In place | New tuple, every index updated (except HOT updates) |

## 4. What is wraparound?

PostgreSQL uses **32-bit transaction ids**; VACUUM must "freeze" old tuples. If freezing falls behind (autovacuum blocked by long transactions), the DB approaches wraparound and **stops accepting writes** to protect data.

## Summary

- MVCC: multiple versions, reads don't block writes.
- InnoDB: undo log; PostgreSQL: new tuples in the table.
- RR: one read view per transaction; RC: one per statement.
- Snapshot reads differ from current reads.

## Follow-up questions

- **Why are long transactions dangerous for MVCC?** They pin an old snapshot: purge/VACUUM can't clean anything newer.
- **Update-heavy tables on PostgreSQL?** A lower `fillfactor` to enable HOT updates (updates that don't touch indexes), per-table autovacuum tuning.
- **When does PostgreSQL RR take its snapshot?** At the transaction's first statement, not at `BEGIN`.
- **Trap:** "MVCC means no locks." Writes still lock rows; MVCC only keeps reads from waiting.
