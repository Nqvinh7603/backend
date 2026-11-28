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

**1–N**: the reference column goes in the child table. **1–1**: in the table created later, with `UNIQUE`. **N–N**: a join table whose PK combines two foreign keys. The reference column is **data**; a foreign key is a **constraint** on it so it always points at an existing parent row. By default **keep FKs** when parent and child live in the same database.

## 1. Where does the reference column go?

| Relationship | Goes in | Example |
|---|---|---|
| 1–N | Child table | `order_item.order_id` |
| 1–1 | The later table, `UNIQUE` | `payment_txn.order_id UNIQUE` |
| N–N | Join table, composite PK | `booking_passenger (booking_id, passenger_id)` |
| Two relations to the same table | Two separate FKs | `flight.departure_airport`, `flight.arrival_airport` + `CHECK (departure_airport <> arrival_airport)` |

**1–1 in `payment_txn`**: when an order is created there's no transaction yet, so no insert-then-update; a transaction without an order (a donation) doesn't change the `orders` table.

## 2. Why not store a "passenger list" in one column?

It violates 1NF, can't carry an FK, and makes "which flights did this passenger take" hard. Use a join table, plus an index on `(passenger_id, booking_id)` for the reverse direction.

## 3. What does an FK cost?

Checking it is **one index lookup** on the parent key. Locking differs:

- **InnoDB**: takes a **shared lock** on the parent row until the transaction ends, blocking any `UPDATE` of that parent. A hot parent (a `product` ordered constantly) becomes a source of lock waits and deadlocks.
- **PostgreSQL**: only `FOR KEY SHARE`, blocking deletes and key changes but not updates of ordinary columns.

## 4. When do you drop an FK?

- Parent and child are on **different shards/services**.
- An online DDL tool doesn't support FKs (gh-ost).
- **Measured lock contention**.

If you drop it, still **keep the index** on the reference column, and either check with a lock (`SELECT ... FOR SHARE`, then insert) or run an **orphan-detection job**. A plain `SELECT` then `INSERT` has a race condition.

## Summary

- 1–N in the child; 1–1 in the later table + `UNIQUE`; N–N via a join table.
- An FK is a constraint on the reference column.
- InnoDB share-locks the parent; PostgreSQL only `FOR KEY SHARE`.
- Drop FKs across shards/services; compensate with locking and reconciliation.

## Follow-up questions

- **Does PostgreSQL index FK columns automatically?** No; without an index, deleting a parent scans the whole child table.
- **Do join tables need audit columns?** Usually just `created_at`.
- **Should you use `ON DELETE CASCADE`?** Fine for data that wholly belongs to the parent (an order's line items); avoid it for important business data, since one mistaken delete spreads through the whole tree.
- **Trap:** "FKs are slow, production doesn't use them." Within one database the cost is usually negligible next to the risk of orphaned data.
