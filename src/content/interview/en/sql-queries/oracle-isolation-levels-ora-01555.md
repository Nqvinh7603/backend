---
title: "Which isolation levels does Oracle have, and why does a long report die with ORA-01555?"
level: senior
access: pro
order: 770
subtopic: oracle
tags: [oracle, isolation-level, mvcc, undo]
posts: [transaction-ben-trong-mvcc-undo-log, transaction-isolation-locking, transaction-gay-hai-va-cach-tim]
related: [isolation-levels-read-anomalies, mvcc-read-view-innodb-postgresql, lost-update-write-skew-serializable]
quiz:
  question: "A report reads the orders table for 40 minutes while the app keeps writing, then dies with ORA-01555. Why?"
  options:
    - "The app locked the table and the report waited too long"
    - "The report read uncommitted data"
    - "The two deadlocked and Oracle killed the report"
    - "The old version of a row it needed was overwritten in undo"
  answer: 3
  why: "A query must see the data as it was when the query started, so Oracle rebuilds old versions from undo. Heavy writes reuse that space; when the old version is gone you get snapshot too old."
  wrong:
    - "In Oracle writers do not block readers. A plain `SELECT` does not wait for locks."
    - "Oracle has no dirty reads at any level."
    - "A plain `SELECT` holds no row locks, so there is no cycle with the app."
---

## Short answer

Oracle has **`READ COMMITTED`** (the default), **`SERIALIZABLE`** and `READ ONLY`. Reads and writes do not block each other: Oracle rebuilds old versions from **undo**. If a query runs so long that the old version is overwritten, you get **ORA-01555: snapshot too old**.

| Level | Sees data as of | The price |
|---|---|---|
| `READ COMMITTED` | Statement start | Two reads can differ |
| `SERIALIZABLE` | Transaction start | ORA-08177, run it again |
| `READ ONLY` | Transaction start | No writes |

**3 points to say:**

1. There are never dirty reads.
2. There is no `REPEATABLE READ`.
3. ORA-01555 loses the old version, not your data.

## 1. Why does ORA-01555 happen?

```mermaid
sequenceDiagram
  participant R as Report
  participant U as Undo
  participant A as App
  Note over R: 09:00 starts reading
  A->>U: 09:10 changes order 7, old version goes to undo
  A->>U: 09:35 many writes, the old space is reused
  R->>U: 09:38 needs order 7 as of 09:00
  U-->>R: Gone: ORA-01555
```

Fix it in this order:

1. Shorten the report: add an index, split by day.
2. Do not `COMMIT` while looping over a cursor: the job overwrites the undo it is about to need.
3. Give undo more space and raise `UNDO_RETENTION`. Oracle tries to keep that long, it does not promise.

## 2. What if Spring asks for `REPEATABLE_READ`?

The Oracle driver refuses (ORA-17030). If two reads must match, use `SERIALIZABLE` and be ready to retry:

```java
@Transactional(isolation = Isolation.SERIALIZABLE)
public void closeDay(LocalDate day) { /* read totals, write the ledger */ }
// The caller: on ORA-08177 call the whole method again, a few times at most
```

You get ORA-08177 when you update a row that someone else changed and committed after your transaction began.

## 3. What does `SERIALIZABLE` prevent?

The whole transaction looks at one fixed copy of the data. Two transactions that read the same thing and update **two different rows** both succeed (write skew). Stop it with `SELECT … FOR UPDATE` on one shared row.

## Follow-up questions

- **Does PostgreSQL have this error?** Old versions stay in the table until `VACUUM` removes them. A long transaction bloats the table instead.
- **Is Spring's `readOnly = true` enough?** By default it is a hint. Turn on `enforceReadOnly` in `JdbcTransactionManager` to send `SET TRANSACTION READ ONLY`.
- **Trap:** "Use `SERIALIZABLE` to be safe." Write skew still gets through, and callers have to write the retry.
