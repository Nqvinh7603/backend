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
---

## Short answer

Each row has a **`version` column bumped on every write**; the UPDATE carries **a condition on the old version**: if someone wrote first, **0 rows** are affected and JPA throws `OptimisticLockException`. Don't use a **timestamp**: its resolution is limited and clocks can drift or go backwards.

```mermaid
flowchart TD
  A["A and B both read<br/>booking version 7"] --> W1["A: UPDATE ... WHERE version = 7"]
  W1 -->|"1 row"| OK["A succeeds<br/>version becomes 8"]
  A --> W2["B: UPDATE ... WHERE version = 7"]
  W2 -->|"0 rows"| E["OptimisticLockException<br/>reload or retry"]
```

**3 points to say:**

1. **`@Version` + `WHERE version = ?`**, bumping the version on each write; **0 rows means a conflict** (Spring: `ObjectOptimisticLockingFailureException`).
2. Use an **integer**, not a timestamp; across several requests send **version/ETag + `If-Match`** and return **409/412** on mismatch.
3. **Bulk UPDATEs** (`@Modifying`) don't bump the version and skip listeners: **`SET version = version + 1`** yourself and add a status condition.

## 1. The declaration and the generated SQL?

```java
@Entity class Booking {
    @Id Long id;
    @Version Long version;
    @Enumerated(EnumType.STRING) Status status;
}
```

```sql
UPDATE booking SET status = 'PAID', version = 8
WHERE id = 42 AND version = 7;   -- 0 rows → conflict
```

## 2. Edits spanning several requests?

Send `version` (or an **ETag**) to the client; the client sends it back on save (`If-Match`); the server compares and returns **409/412** on mismatch so the user reloads. Without this, optimistic locking only protects **within one transaction**.

## 3. What's the trap with bulk UPDATEs?

A job moving many bookings to `EXPIRED` with `@Modifying`:

- **Doesn't bump `version`**: a user paying with the old version still succeeds and overwrites `EXPIRED`. You must `SET version = version + 1` yourself and add a state condition (`WHERE status = 'HELD' AND expires_at < now()`).
- **Skips listeners/`@PreUpdate`**: audit tables fed by entity listeners stay empty; use a DB trigger or write history in the same transaction.
- **Managed entities keep stale values** in the context.

## Follow-up questions

- **Handling `OptimisticLockException`?** Retry automatically if the operation can be recomputed (idempotent), or return 409 to the user.
- **`@Version` on an `Instant`?** JPA allows it, but it's less reliable; use `Long`/`Integer`.
- **High contention?** Retries pile up; switch to an atomic UPDATE or a pessimistic lock.
- **Trap:** "`@Version` protects every write path." Only writes that go through the entity check the version.
