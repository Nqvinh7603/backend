---
title: "What are lost updates and write skew? Which isolation level prevents them, and how should apps retry?"
level: senior
access: max
order: 150
subtopic: acid-isolation
tier: extended
tags: [lost-update, write-skew, serializable, retry]
posts: [transaction-isolation-locking, transaction-ben-trong-mvcc-undo-log]
related: [isolation-levels-read-anomalies, optimistic-vs-pessimistic-locking, jpa-lock-mode-types-pessimistic-write]
quiz:
  question: "A shift needs at least 1 doctor on call and has 2. Both doctors read that 2 are on call, each sets their own row to off, and both commit. What is this?"
  options:
    - "Write skew: different rows written, a shared invariant broken"
    - "Lost update: one update overwrites the other"
    - "Dirty read: reading uncommitted data"
    - "Deadlock: both sides wait for each other's locks"
  answer: 0
  why: "Each side updates a different row, so nothing is overwritten, yet together they leave 0 doctors; only SERIALIZABLE or explicitly locking the whole set prevents it. A lost update is two sides overwriting the same row."
  wrong:
    - "A lost update needs both sides writing the same row. Here each doctor edits their own row and both writes survive."
    - "Both read committed data (2 doctors on call). Neither read the other's uncommitted change."
    - "Neither side waits for the other and both commit fine. That is exactly why the invariant breaks."
---

## Short answer

A lost update makes one change disappear. Write skew breaks a shared rule even though nobody overwrites anybody; stop it with SERIALIZABLE or a lock on everything that was read.

```mermaid
flowchart TD
  R["2 doctors on call<br/>rule: at least 1"] --> A["A reads: 2 left<br/>goes off, updates row A"]
  R --> B["B reads: 2 left<br/>goes off, updates row B"]
  A --> Z["Both commit: 0 left<br/>invariant broken"]
  B --> Z
  Z -->|"prevent with"| F["SERIALIZABLE or<br/>FOR UPDATE the whole set"]
```

**3 points to say:**

1. Lost update: overwriting the same row.
2. Write skew: writing different rows.
3. SERIALIZABLE aborts one side; you must retry.

## 1. Lost update: withdrawing 100 and 200 from a balance of 500

Both transactions read 500. One works out 400 and writes it, the other works out 300 and overwrites that. The final balance is 300 when it should be 200.

The simplest fix is to let the database subtract: `UPDATE ... SET balance = balance - 100`. If the calculation has to happen in Java, read with `FOR UPDATE` or use a version column. At REPEATABLE READ, PostgreSQL gives the later writer an error, while MySQL lets it overwrite.

## 2. Write skew: two doctors go off call together

A shift must always have at least one doctor. Both doctors read that 2 are on call, each sets their own row to off, and both commit. The shift now has 0 doctors, and a version on each row can't detect it because no row was overwritten.

If you know which rows to lock, run `FOR UPDATE` on every on-call doctor before counting. If that is hard to pin down, use SERIALIZABLE.

## 3. Retry the whole transaction on error `40001`

PostgreSQL aborts one side with SQLSTATE `40001`. What that side has read is no longer valid, so it must start again from the first SELECT in a new transaction. Cap the attempts and wait a random delay between them. Send emails after the commit, or every retry sends another.

## Follow-up questions

- **Where does the retry go in Spring?** Around the `@Transactional` method, for example with Spring Framework 7's `@Retryable`.
- **What if many transactions are aborted?** Shorten the transaction and explicitly lock the rows that conflict most.
- **Trap:** Thinking SERIALIZABLE runs transactions one at a time and leaving out the retry. PostgreSQL still runs them in parallel, and users will get the `40001` error.
