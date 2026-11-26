---
title: "What are lost updates and write skew? Which isolation level prevents them, and how should apps retry?"
level: senior
access: pro
order: 40
tags: [lost-update, write-skew, serializable, retry]
posts: [transaction-isolation-locking, transaction-ben-trong-mvcc-undo-log]
related: [isolation-levels-read-anomalies, optimistic-vs-pessimistic-locking, jpa-lock-mode-types-pessimistic-write]
---

## Short answer

Lost update: two transactions read the same value, compute, and overwrite each other, so one update disappears. Write skew: two transactions read the same data set and each writes a different row; each is valid alone, but together they break an invariant (two doctors both going off call when "at least one must stay on call"). PostgreSQL REPEATABLE READ prevents lost updates (it raises a serialization error); MySQL REPEATABLE READ doesn't. Only SERIALIZABLE or explicit locking prevents write skew.

## Deep dive

MySQL REPEATABLE READ: `UPDATE` is a current read, so an app-side read-modify-write (snapshot `SELECT`, then `UPDATE ... SET balance = ?`) silently overwrites. PostgreSQL REPEATABLE READ detects the row was changed by another transaction after the snapshot and throws `could not serialize access due to concurrent update`.

Preventing lost updates on any database: atomic updates (`SET balance = balance - 100 WHERE balance >= 100`), `SELECT ... FOR UPDATE`, or version-based optimistic locking.

Write skew requires locking the whole set you read (`FOR UPDATE` on the relevant rows, or a shared "coordination" row), a database constraint, or SERIALIZABLE. PostgreSQL SERIALIZABLE (SSI) doesn't add locks; it tracks read-write dependencies and aborts one side with SQLSTATE `40001`.

If you choose SERIALIZABLE, the application must:

- Retry the whole transaction on `40001` (and deadlock `40P01`), with a bounded number of attempts and jittered backoff.
- Keep the retry loop outside the transaction: an aborted transaction can't be reused; you need a new one that re-reads the data. In Spring, retry around the `@Transactional` method (Spring Retry `@Retryable` on the outside), not inside it.
- Keep transactions short and mark them `READ ONLY` when possible to cut false positives.
- Keep non-repeatable side effects (emails, API calls) outside or behind an outbox.

## Tips & follow-ups

- Follow-up: what if the abort rate is high? Measure, shrink the transaction, consider explicit locks on hot spots.
- Senior angle: clearly separate MySQL and PostgreSQL behaviour under the same isolation-level name.
- **Common misconception:** SERIALIZABLE runs transactions one at a time. It only guarantees a result equivalent to some serial order.
