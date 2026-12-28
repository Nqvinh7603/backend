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
  question: "A report reads the orders table for 40 minutes while the app keeps writing, then fails with ORA-01555. Why?"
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

Oracle has `READ COMMITTED` (the default), `SERIALIZABLE` and `READ ONLY`. Reads and writes don't block each other, thanks to old versions kept in undo. Once an old version is overwritten, you get ORA-01555: snapshot too old.

| Level | Sees data as of | The price |
|---|---|---|
| `READ COMMITTED` | Statement start | Two reads can differ |
| `SERIALIZABLE` | Transaction start | ORA-08177, run it again |
| `READ ONLY` | Transaction start | No writes |

**3 points to say:**

1. There are never dirty reads.
2. There is no `REPEATABLE READ`.
3. ORA-01555 loses the old version, not your data.

## 1. ORA-01555 means undo has overwritten the old version

The report starts at 09:00, so it must see order 7 as it was at 09:00, even though the app changed it at 09:10. Oracle rebuilds that version from undo, and undo space is limited.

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
2. Don't `COMMIT` while looping over a cursor, because the job can overwrite the undo it is about to need.
3. Give undo more space and raise `UNDO_RETENTION`. Oracle tries to keep that long but doesn't promise it.

## 2. The Oracle driver refuses Spring's `REPEATABLE_READ`

Ask for that level and the driver throws ORA-17030. If two reads must match, use `SERIALIZABLE` and be ready to retry:

```java
@Transactional(isolation = Isolation.SERIALIZABLE)
public void closeDay(LocalDate day) { /* read totals, write the ledger */ }
// The caller: on ORA-08177 call the whole method again, a few times at most
```

You get ORA-08177 when you update a row that someone else changed and committed after your transaction began.

## 3. Oracle's `SERIALIZABLE` still allows write skew

Every shift needs at least one person on call. Two transactions both count two people, and each lets one of them go. They update different rows, so both commit, and the shift is empty.

To stop it, make both `UPDATE` one shared row, such as the row for that shift. The later one gets ORA-08177 and has to run again.

## Follow-up questions

- **Does PostgreSQL have this error?** No. Old versions stay in the table until `VACUUM`, so a long transaction bloats the table instead.
- **Is Spring's `readOnly = true` enough?** By default it is a hint. Turn on `enforceReadOnly` in `JdbcTransactionManager` to send `SET TRANSACTION READ ONLY`.
- **Trap:** Setting `SERIALIZABLE` everywhere still lets write skew through, and any caller that forgets to retry shows ORA-08177 to a user.
