---
title: "How does MVCC work in InnoDB and PostgreSQL, and when is a read view created?"
level: mid
access: pro
order: 130
subtopic: acid-isolation
tags: [mvcc, innodb, postgresql, vacuum]
posts: [transaction-ben-trong-mvcc-undo-log, transaction-isolation-locking]
related: [isolation-levels-read-anomalies, long-transaction-harm-idle-in-transaction, acid-transaction-properties]
quiz:
  question: "InnoDB, REPEATABLE READ: A runs `BEGIN` but no statement yet. B commits a change. Only then does A run a `SELECT`. What does A see, and why?"
  options:
    - "It does not see it, because the read view is created at `BEGIN`"
    - "It does not see it, because RR only shows data from before A started"
    - "It sees it, because the read view is only created at the first SELECT"
    - "It sees it, because under RR every SELECT creates a new read view"
  answer: 2
  why: "In InnoDB, `BEGIN` does not create a read view; it is created at the first SELECT and reused for the whole transaction. A new read view per statement is READ COMMITTED behavior, not REPEATABLE READ."
---

## Short answer

**MVCC** keeps several versions of a row so **readers don't block writers**: each transaction reads from a consistent snapshot. **InnoDB** updates in place and keeps old versions in the **undo log**; **PostgreSQL** writes a **new tuple**, leaving the old one in the table until VACUUM.

```mermaid
flowchart TD
  S["Plain SELECT"] --> V["Read view<br/>RR: made at first SELECT"]
  V --> R["Latest row version<br/>DB_TRX_ID"]
  R -->|"not visible yet"| U["Follow undo chain<br/>via DB_ROLL_PTR"]
  U --> O["Visible older version"]
  F["FOR UPDATE, UPDATE"] -->|"current read"| R
```

**3 points to say:**

1. **InnoDB**: old versions in the **undo log**, cleaned by purge; **PostgreSQL**: **new tuples** in the table, cleaned by **VACUUM** (risk of bloat, wraparound).
2. **REPEATABLE READ**: one read view made at the **first SELECT**, used for the whole transaction; **READ COMMITTED**: a new read view **per statement**.
3. **Snapshot reads differ from current reads**: `FOR UPDATE`/`UPDATE`/`DELETE` read the latest committed version, so one transaction can see two values.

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

## Follow-up questions

- **Why are long transactions dangerous for MVCC?** They pin an old snapshot: purge/VACUUM can't clean anything newer.
- **Update-heavy tables on PostgreSQL?** A lower `fillfactor` to enable HOT updates (updates that don't touch indexes), per-table autovacuum tuning.
- **When does PostgreSQL RR take its snapshot?** At the transaction's first statement, not at `BEGIN`.
- **Trap:** "MVCC means no locks." Writes still lock rows; MVCC only keeps reads from waiting.
