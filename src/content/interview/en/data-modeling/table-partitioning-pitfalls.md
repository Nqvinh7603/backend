---
title: "When should you partition a table, and what can break when partitioning orders by created_at?"
level: senior
access: pro
order: 510
tags: [partitioning, scaling, postgresql]
posts: [join-algorithm-va-partition, database-bai-tap-thu-vien]
related: [postgresql-index-types-gin-gist-brin, add-index-on-large-production-table, join-algorithms-nested-loop-hash-merge]
---

## Short answer

Partitioning splits one logical table into several physical tables by a key (range, list, hash). It pays off when the table is very large (hundreds of GB, hundreds of millions of rows), most queries filter on the partition key, and old data needs to be deleted or archived in chunks. Main risks: queries without the partition key scan every partition, unique/PK constraints must include the partition key, and creating new partitions must be automated.

## Deep dive

**Before partitioning a big slow table**, ask in order: are queries and indexes optimized? Can old data be archived? Would a read replica or cache help? Partitioning does not make an id lookup faster — a 3-level vs 4-level B-tree differs very little.

**Don't partition** small tables (planning overhead, many files) or tables queried mainly by `id`: `WHERE id = ?` without `created_at` must probe the index of *every* partition.

**Partitioning `orders` by `created_at` — what breaks:**

- **PK/unique:** PostgreSQL requires the partition key in every unique constraint → the PK becomes `(id, created_at)`; global uniqueness of `id` is no longer enforced (you rely on the sequence/UUID).
- **FKs referencing `orders`** need both columns; ORMs like Hibernate must map a composite id or drop the FK.
- **Pruning fails:** `WHERE created_at::date = ?`, mismatched parameter types, or `now()` in a prepared statement prevent plan-time pruning (PG 11+ has runtime pruning, but not for every case).
- **Forgetting future partitions** → inserts fail (or pile into a bloated default partition). Use `pg_partman` or a job that creates partitions months ahead.
- **Updates that change the partition key** move rows between partitions (delete + insert).
- Too many partitions (thousands) slow down planning and take many locks.

The biggest win: dropping old data with `DETACH/DROP PARTITION` instantly instead of `DELETE`-ing tens of millions of rows; vacuum and indexes stay small per partition.

## Tips & follow-ups

- Distinguish partitioning (within one server) from sharding (across servers).
- Follow-up: "An 'overdue loans' screen is slow on a 50-million-row table?" → a partial index `WHERE returned_at IS NULL` is usually enough, no partitioning needed.
- Pick granularity from query patterns and retention: monthly is common.
- **Common misconception:** "partitioning makes every query faster" — queries without the partition key are often slower.
