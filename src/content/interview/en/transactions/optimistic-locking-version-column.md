---
title: "How does optimistic locking with a version column work, and why not use a timestamp?"
level: mid
access: pro
order: 330
subtopic: concurrency-control
tags: [optimistic-locking, version, jpa]
posts: [optimistic-va-pessimistic-locking, dat-ve-may-bay-booking-ledger-lich-su]
related: [optimistic-vs-pessimistic-locking, jpa-lock-mode-types-pessimistic-write]
quiz:
  question: "A and B both read a row with `version = 7`. A writes first and succeeds. B runs `UPDATE ... SET version = 8 WHERE id = ? AND version = 7`. Result?"
  options:
    - "B waits for A to commit, then overwrites A"
    - "0 rows affected, and JPA throws `OptimisticLockException`"
    - "B succeeds and the version becomes 9"
    - "The database reports a deadlock between A and B"
  answer: 1
  why: "A already bumped the version to 8, so B's `version = 7` condition matches no row; 0 rows means a conflict. Optimistic locking holds no lock between read and write, so there is no overwrite and no deadlock."
  wrong:
    - "A has finished writing, so B does not wait. And `version = 7` no longer matches, so B overwrites nothing."
    - "B's `WHERE` demands `version = 7`, but the row is already at version 8, so no row is updated."
    - "A deadlock needs two transactions holding locks and waiting on each other. Here B simply finds no matching row."
---

## Short answer

Every write bumps the `version` column by one. The UPDATE uses the version you read as a condition; if someone wrote first, 0 rows change and JPA throws `OptimisticLockException`.

```mermaid
flowchart TD
  A["A and B both read<br/>booking version 7"] --> W1["A: UPDATE ... WHERE version = 7"]
  W1 -->|"1 row"| OK["A succeeds<br/>version becomes 8"]
  A --> W2["B: UPDATE ... WHERE version = 7"]
  W2 -->|"0 rows"| E["OptimisticLockException<br/>reload or retry"]
```

**3 points to say:**

1. `@Version` + `WHERE version = ?`, 0 rows means conflict.
2. Use an integer, not a timestamp.
3. Bulk UPDATEs don't bump the version.

## 1. `WHERE version = 7` stops the second writer

Two staff members open booking 42 and both get `version = 7`. The first clicks "paid", and Hibernate uses `@Version` to generate the UPDATE:

```java
@Entity class Booking { @Id Long id; @Version Long version; }
```

```sql
UPDATE booking SET status = 'PAID', version = 8
WHERE id = 42 AND version = 7;   -- 0 rows → conflict
```

The first writer changes 1 row. The second one's statement also asks for version 7, but the row is now at 8, so it matches 0 rows. Nobody holds a lock between reading and writing.

## 2. A timestamp can repeat across two writes

MySQL's `DATETIME` is only precise to the second by default. Two writes within one second leave the same value, so the later writer still passes the condition and wipes out the other change. Servers whose clocks disagree cause trouble too. An integer that goes up by one per write doesn't depend on any clock.

## 3. An edit form has to carry the version through the client

Return the `version` (or an ETag) with the data and have the client send it back on save. The server compares it with the version in the database and answers 409 on a mismatch, or 412 if the client uses the `If-Match` header. Skip that comparison and the save request loads the newest version itself, so it can still overwrite.

## 4. A bulk UPDATE doesn't bump the version

An UPDATE in `@Modifying` goes straight to the database, past `@Version` and entity listeners. Add `version = version + 1` yourself, or someone holding the old version can still overwrite the row.

## Follow-up questions

- **What do you do with the conflict error?** Retry in a new transaction if the work can be recomputed, or return 409. In Spring the exception is `ObjectOptimisticLockingFailureException`.
- **High contention?** Retries pile up; switch to an atomic UPDATE or a pessimistic lock.
- **Trap:** `@Version` only protects writes made through the entity. A job running hand-written SQL still overwrites data with no exception at all.
