---
title: "How does optimistic locking with a version column work, and why not use a timestamp?"
level: mid
access: pro
order: 320
subtopic: concurrency-control
tags: [optimistic-locking, version, jpa]
posts: [optimistic-va-pessimistic-locking, dat-ve-may-bay-booking-ledger-lich-su]
related: [optimistic-vs-pessimistic-locking, jpa-lock-mode-types-pessimistic-write]
---

## Short answer

Each row has a **`version` column incremented on every write**. The UPDATE includes **the old version as a condition** and bumps it: if someone wrote first, the condition fails, **0 rows** change, and JPA throws `OptimisticLockException` (Spring: `ObjectOptimisticLockingFailureException`). Don't use a **timestamp**: resolution is limited, clocks across machines drift and can go backwards, so two writes may get the same value.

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

## Summary

- `@Version` + `WHERE version = ?`; 0 rows means conflict.
- Use integers, not timestamps.
- Across requests: version/ETag + `If-Match`, return 409/412.
- Bulk updates must bump the version themselves.

## Follow-up questions

- **Handling `OptimisticLockException`?** Retry automatically if the operation can be recomputed (idempotent), or return 409 to the user.
- **`@Version` on an `Instant`?** JPA allows it, but it's less reliable; use `Long`/`Integer`.
- **High contention?** Retries pile up; switch to an atomic UPDATE or a pessimistic lock.
- **Trap:** "`@Version` protects every write path." Only writes that go through the entity check the version.
