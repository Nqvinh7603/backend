---
title: "How does MVCC work in InnoDB and PostgreSQL, and when is a read view created?"
level: mid
access: pro
order: 140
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
  wrong:
    - "A plain `BEGIN` creates no read view. To get one at once you need `START TRANSACTION WITH CONSISTENT SNAPSHOT`."
    - "RR's cut-off is the first read, not `BEGIN`. B committed before that point, so A sees it."
    - "Right result, wrong reason: under RR the first SELECT's read view lasts the whole transaction. One per SELECT is READ COMMITTED."
---

## Short answer

MVCC keeps several versions of a row so readers don't block writers. InnoDB keeps old versions in the undo log; PostgreSQL keeps them in the table until VACUUM removes them.

```mermaid
flowchart TD
  S["Plain SELECT"] --> V["Read view<br/>RR: made at first SELECT"]
  V --> R["Latest row version<br/>DB_TRX_ID"]
  R -->|"not visible yet"| U["Follow undo chain<br/>via DB_ROLL_PTR"]
  U --> O["Visible older version"]
  F["FOR UPDATE, UPDATE"] -->|"current read"| R
```

**3 points to say:**

1. Reads use a snapshot and never wait for writers.
2. RR takes the snapshot at the first SELECT.
3. `FOR UPDATE` reads the latest version.

## 1. `SELECT` returns 500 but `FOR UPDATE` returns 300

A reads the balance, B takes out 200 and commits, then A reads again with `FOR UPDATE`. Both of A's statements are in one transaction:

```sql
-- MySQL, REPEATABLE READ
SELECT balance FROM account WHERE id = 1;             -- 500 (snapshot)
SELECT balance FROM account WHERE id = 1 FOR UPDATE;  -- 300 (latest)
```

A plain SELECT reads from the snapshot. `FOR UPDATE`, UPDATE and DELETE have to lock the row, so InnoDB takes the latest committed version. PostgreSQL at the same level fails with `could not serialize access due to concurrent update`, and the app has to rerun the transaction.

## 2. The read view is created at the first SELECT

A read view records which transactions are still in progress, so InnoDB knows whose changes must stay hidden. Under REPEATABLE READ, `BEGIN` doesn't create one; the first SELECT does, and the whole transaction then shares it. So if B commits after A's `BEGIN` but before A's first SELECT, A still sees the change. READ COMMITTED creates a new read view for each SELECT.

## 3. InnoDB cleans the undo log, PostgreSQL cleans the table

InnoDB changes the row in place and puts the old value in the undo log. Whoever needs the old version follows `DB_ROLL_PTR`, and purge removes it once nobody does. PostgreSQL writes a new row version into the table and the old one stays until VACUUM. When cleanup falls behind, InnoDB's undo grows and PostgreSQL's tables bloat.

## Follow-up questions

- **How does a long transaction hurt MVCC?** It holds an old snapshot, so versions replaced after that point can't be cleaned yet.
- **What is wraparound?** PostgreSQL uses 32-bit transaction ids; if VACUUM falls too far behind, it stops accepting writes.
- **Trap:** With MVCC, writes still lock rows. Two UPDATEs on the same row still wait for each other and can still deadlock.
