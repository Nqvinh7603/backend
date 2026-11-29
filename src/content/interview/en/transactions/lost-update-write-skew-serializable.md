---
title: "What are lost updates and write skew? Which isolation level prevents them, and how should apps retry?"
level: senior
access: pro
order: 140
subtopic: acid-isolation
tags: [lost-update, write-skew, serializable, retry]
posts: [transaction-isolation-locking, transaction-ben-trong-mvcc-undo-log]
related: [isolation-levels-read-anomalies, optimistic-vs-pessimistic-locking, jpa-lock-mode-types-pessimistic-write]
---

## Short answer

**Lost update**: two transactions read the same value, compute and overwrite it, and **one update is lost**. **Write skew**: two transactions read the same set of data and **each writes a different row**; each is valid alone, but together they break an invariant. PostgreSQL REPEATABLE READ prevents lost updates; **MySQL REPEATABLE READ doesn't**. Only **SERIALIZABLE or explicit locking** prevents write skew.

## 1. What do the two look like?

- **Lost update**: balance 500; A and B both read 500, A writes 400, B writes 300. The result is 300 instead of 200.
- **Write skew**: the rule is "at least one doctor on call". Two doctors both see 2 on call and both request leave (each updating their own row): 0 left.

## 2. Which isolation levels stop them?

| Anomaly | MySQL RR | PostgreSQL RR | SERIALIZABLE |
|---|---|---|---|
| Lost update | No, silent overwrite | Yes, serialization error | Yes |
| Write skew | No | No | Yes |

MySQL RR: `UPDATE` is a current read, so reading a snapshot and then `SET balance = ?` overwrites silently. PostgreSQL RR throws `could not serialize access due to concurrent update`.

## 3. Preventing lost updates on any DB?

```sql
UPDATE account SET balance = balance - 100
WHERE id = ? AND balance >= 100;      -- atomic update
```

Or `SELECT ... FOR UPDATE`, or optimistic locking with a version.

## 4. Preventing write skew?

- **Lock the whole set you read**: `FOR UPDATE` on the related rows, or one shared "coordination" row.
- **A DB constraint**, if it can be expressed.
- **SERIALIZABLE**: PostgreSQL uses SSI (serializable snapshot isolation), which adds no locks but tracks read-write dependencies and aborts one side with SQLSTATE `40001`.

## 5. With SERIALIZABLE, how must the app retry?

- Retry **the whole transaction** on `40001` (and deadlock `40P01`), with a bounded count and random backoff.
- The retry loop sits **outside the transaction**: an aborted transaction can't be reused; start a new one and reread.
- Keep transactions short; declare `READ ONLY` when possible to reduce false aborts.
- Non-repeatable side effects (emails, API calls) go outside, or through an outbox.

## Summary

- Lost update: overwriting the same row; write skew: writing different rows, breaking a shared invariant.
- MySQL RR doesn't stop lost updates; PostgreSQL RR does.
- Write skew needs SERIALIZABLE or explicit locks.
- SERIALIZABLE requires retries outside the transaction.

## Follow-up questions

- **Where does the retry go in Spring?** Around the `@Transactional` method, for example `@Retryable` (built into Spring Framework 7) on the calling layer.
- **High abort rate?** Measure, narrow the transaction, use explicit locks on hot spots.
- **Same isolation name, different behavior?** Yes: always say whether you mean MySQL or PostgreSQL.
- **Trap:** "SERIALIZABLE runs transactions one at a time." It only guarantees a result equivalent to some serial order.
