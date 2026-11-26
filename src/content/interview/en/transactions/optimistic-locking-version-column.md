---
title: "How does optimistic locking with a version column work, and why not use a timestamp?"
level: mid
access: pro
order: 90
tags: [optimistic-locking, version, jpa]
posts: [optimistic-va-pessimistic-locking, dat-ve-may-bay-booking-ledger-lich-su]
related: [optimistic-vs-pessimistic-locking, jpa-lock-mode-types-pessimistic-write]
---

## Short answer

Each row has a `version` column incremented on every write. The UPDATE includes the old version as a condition and bumps it: if someone wrote first, the condition fails, zero rows are affected, and JPA throws `OptimisticLockException` (Spring: `ObjectOptimisticLockingFailureException`). Don't use a timestamp: resolution is limited, clocks drift between machines and can go backwards, so two writes may get the same value.

## Deep dive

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

For edits spanning several requests: send the `version` (or an ETag) to the client, have it sent back on save (`If-Match`), compare on the server, and return 409/412 on mismatch so the user reloads. Without that step, optimistic locking only protects within a single transaction.

Pitfalls when a job bulk-updates bookings to EXPIRED:

- `@Modifying` JPQL/plain SQL doesn't bump `version`, so a user paying with the old version still succeeds and overwrites EXPIRED. You must `SET version = version + 1` and add a status condition (`WHERE status = 'HELD' AND expires_at < now()`).
- Bulk updates skip listeners/`@PreUpdate`, so history/audit tables fed by entity listeners get no rows; use a database trigger or write history in the same statement/transaction.
- Managed entities in the context keep stale values.

## Tips & follow-ups

- Follow-up: how do you handle `OptimisticLockException`? Retry automatically if the operation can be recomputed (idempotent), or return 409 to the user.
- Senior angle: use an integer version; `@Version` on `Instant` is supported by JPA but less reliable.
- **Common misconception:** `@Version` protects every write path. Only writes going through the entity check the version.
