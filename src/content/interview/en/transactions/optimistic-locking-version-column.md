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

Each row has a **`version` column bumped on every write**. The UPDATE includes **the old version as a condition**: if someone wrote first, **0 rows** change and JPA throws `OptimisticLockException`.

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

## 1. What SQL does it produce?

Like editing a shared document with numbered versions: you edit version 7, but someone already saved version 8, so yours is rejected.

```java
@Entity class Booking { @Id Long id; @Version Long version; }
```

```sql
UPDATE booking SET status = 'PAID', version = 8
WHERE id = 42 AND version = 7;   -- 0 rows → conflict
```

## 2. What about a form edited over several requests?

Send the `version` (or an **ETag**) to the client; it sends it back when saving (`If-Match` header); a mismatch returns **409/412** so the user reloads.

## 3. What's the trap with bulk UPDATEs?

A `@Modifying` bulk UPDATE **doesn't bump the version** and skips listeners. Add `SET version = version + 1` and a status condition yourself, or someone holding the old version can still overwrite.

## Follow-up questions

- **What to do on `OptimisticLockException`?** Retry if the work can be recomputed, or return 409. In Spring you catch it as `ObjectOptimisticLockingFailureException`.
- **High contention?** Retries pile up; switch to an atomic UPDATE or a pessimistic lock.
- **Trap:** "`@Version` protects every write path." Only writes through the entity check the version.
