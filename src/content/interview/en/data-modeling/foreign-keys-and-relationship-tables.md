---
title: "How do you model 1–1, 1–N and N–N relationships with foreign keys? Should you drop FKs?"
level: mid
access: pro
order: 1060
tags: [data-modeling, foreign-key, relationships]
posts: [quy-trinh-data-modeling-va-table-template, thiet-ke-database-dat-ve-may-bay]
related: [data-modeling-process-new-feature, shard-key-selection-cross-shard-queries]
---

## Short answer

1–N: a reference column on the child table. 1–1: the reference column on the table created later, with `UNIQUE`. N–N: a junction table whose primary key is the two foreign keys. A reference column is data; a foreign key is a constraint on it guaranteeing it points to an existing parent row. Keep FKs by default when parent and child live in the same database and service; drop them when they span shards/services or when locking on the parent causes measurable contention.

## Deep dive

### Where the column goes

- 1–1 `order` ↔ `payment_txn`: put `payment_txn.order_id UNIQUE`. When the order is created there is no transaction yet, so no insert-then-update; transactions without an order (donations) do not force changes to `orders`.
- Two relationships to the same table: `flight.departure_airport` and `flight.arrival_airport` are two separate FKs, plus `CHECK (departure_airport <> arrival_airport)`.
- N–N `booking` ↔ `passenger`: a "list of passengers" column violates 1NF, cannot carry an FK and makes "which trips has this passenger taken" hard. Use `booking_passenger (booking_id, passenger_id)` as the PK; add an index `(passenger_id, booking_id)` for the reverse direction.

### The cost of an FK

Checking an FK is one index lookup on the parent key. But when inserting/updating a child row:

- InnoDB takes a **shared lock** on the parent record until the transaction ends, blocking any `UPDATE` of the parent — a hot parent (a `product` being ordered constantly) becomes a source of lock waits and deadlocks.
- PostgreSQL only takes `FOR KEY SHARE`, which blocks deletes and key changes but not updates of ordinary columns.

### When to drop FKs

Parent and child in different shards/services, online DDL tools that do not support FKs (gh-ost), or measured lock contention. If you drop them, keep the index on the reference column and add a locking check (`SELECT ... FOR SHARE` then insert) or an orphan-detection job; an unlocked `SELECT` then `INSERT` is a race condition.

## Tips & follow-ups

- PostgreSQL does not auto-index the FK column on the child; without it, deleting a parent scans the whole child table.
- Junction tables usually need just `created_at`, not the full set of audit columns.
- Senior point: state explicitly that dropping FKs trades correctness for scalability, and describe the compensating mechanism (reconciliation).
- **Common misconception:** "FKs are slow, production doesn't use them" — within one database the cost is usually negligible compared with the risk of orphaned data.
