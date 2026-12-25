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

**Lost update**: two sides **overwrite the same row**, one change disappears. **Write skew**: each side writes **a different row**, but together they break a shared rule; only **SERIALIZABLE or explicit locking** stops it.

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

## 1. What do the two bugs look like?

Like two people checking the duty roster and both asking for leave: each sees "someone else is on duty", and in the end nobody is.

- **Lost update**: balance 500, both read 500, one writes 400, the other 300. Result 300 instead of 200.
- **Write skew**: rule "at least one doctor on call". Two doctors both see 2 on call, each sets their own row to off: 0 left.

## 2. How do you prevent them?

| Bug | Fix |
|---|---|
| Lost update | `UPDATE ... SET balance = balance - 100`, `FOR UPDATE` or a version |
| Write skew | `FOR UPDATE` the whole set read, or SERIALIZABLE |

MySQL REPEATABLE READ does **not** stop lost updates; PostgreSQL REPEATABLE READ raises an error.

## 3. With SERIALIZABLE, how do you retry?

PostgreSQL aborts one side with code **`40001`**. Retry **the whole transaction**, with the retry loop **outside** it, a limit and a random delay. Things you can't repeat (sending email) happen after commit.

## Follow-up questions

- **Where does the retry go in Spring?** Around the `@Transactional` method, e.g. Spring Framework 7's `@Retryable`.
- **High abort rate?** Shrink the transaction, lock the hot spots explicitly.
- **Trap:** "SERIALIZABLE runs transactions one at a time." It only guarantees the same result as some one-at-a-time order.
