---
title: "Which anomalies does each isolation level prevent: dirty, non-repeatable and phantom reads?"
level: junior
access: free
order: 130
subtopic: acid-isolation
tags: [isolation, anomalies, mysql, postgresql]
posts: [transaction-isolation-locking, transaction-gay-hai-va-cach-tim]
related: [acid-transaction-properties, mvcc-read-view-innodb-postgresql, lost-update-write-skew-serializable]
quiz:
  question: "Inside one transaction you count `WHERE status = 'NEW'` twice and get 5, then 6, because someone just committed a new row. What is this anomaly?"
  options:
    - "Phantom read"
    - "Dirty read"
    - "Non-repeatable read"
    - "Lost update"
  answer: 0
  why: "A phantom is when the same condition returns a different set of rows because a new row was committed. A non-repeatable read is the same row changing value; a dirty read is reading uncommitted data."
  wrong:
    - "A dirty read is reading uncommitted data. Here the new row was already committed."
    - "A non-repeatable read is the same row showing a changed value. Here a new row entered the condition."
    - "A lost update is two transactions overwriting each other on one row. Here you only read and wrote nothing."
---

## Short answer

The isolation level decides how much of other transactions' changes you see; higher levels are slower. PostgreSQL defaults to READ COMMITTED, InnoDB to REPEATABLE READ.

```mermaid
flowchart TD
  RU["READ UNCOMMITTED<br/>dirty reads happen"] -->|"blocks dirty reads"| RC["READ COMMITTED<br/>PostgreSQL default"]
  RC -->|"blocks non-repeatable"| RR["REPEATABLE READ<br/>InnoDB default"]
  RR -->|"blocks every anomaly"| S["SERIALIZABLE"]
```

**3 points to say:**

1. Dirty: reading uncommitted data.
2. Non-repeatable: the same row reads differently.
3. Phantom: the same filter returns a different set of rows.

## 1. Three bad reads when two transactions overlap

Transaction B takes 200 out of an account holding 500 and hasn't committed, yet A already reads 300. If B rolls back, A has just used a balance that never existed. That is a dirty read.

If A reads 500, B commits, and A reads the same row again and gets 300, that is a non-repeatable read. A phantom read happens to a set of rows. A counts `WHERE status = 'NEW'` and gets 5, B adds an order and commits, and A's second count is 6.

## 2. Which isolation level blocks which anomaly

| Level | Dirty | Non-repeatable | Phantom |
|---|---|---|---|
| READ UNCOMMITTED | Possible | Possible | Possible |
| READ COMMITTED | Blocked | Possible | Possible |
| REPEATABLE READ | Blocked | Blocked | Standard allows; MySQL, PG block |
| SERIALIZABLE | Blocked | Blocked | Blocked |

PostgreSQL has no dirty reads at any level: ask for READ UNCOMMITTED and it behaves like READ COMMITTED.

## 3. Set isolation per transaction and avoid `SET SESSION`

If a report needs two SELECTs to agree, put `@Transactional(isolation = Isolation.REPEATABLE_READ)` on that one method. Spring restores the connection's previous level when the transaction ends. If you run `SET SESSION` yourself, the connection returns to the pool with the new level, and the next request to borrow it runs at the wrong one.

## Follow-up questions

- **Make the whole system SERIALIZABLE?** No; transactions would wait on each other or be aborted more often. Use it only where the business case needs it.
- **What does the standard table miss?** Lost update and write skew, both common when code reads first and writes later.
- **Trap:** REPEATABLE READ doesn't stop every race. Write skew still gets through; lost updates still happen on InnoDB, while PostgreSQL raises an error and makes you rerun the transaction.
