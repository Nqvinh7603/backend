---
title: "Auto-increment, UUIDv4 or UUIDv7/ULID as primary key, and why does UUIDv4 slow InnoDB down?"
level: senior
access: pro
order: 160
subtopic: schema-basics
tags: [primary-key, uuid, innodb]
posts: [database-phan-3, database, index-ben-trong-b-tree-clustered-heap]
related: [clustered-index-vs-heap-table, primary-key-vs-unique-key, how-database-index-works-btree]
---

## Short answer

**UUIDv4 is fully random**, so each insert lands **anywhere** in the B+tree: constant page splits, pages only about 50–70% full, a working set that doesn't fit the buffer pool, random disk writes. **InnoDB suffers most** because the PK is the clustered index and sits in every secondary index. Default to **`bigint` identity**; when ids must be generated client-side or distributed, use **UUIDv7/ULID** (time-prefixed, nearly increasing).

## 1. How do the three id types compare?

| Aspect | `bigint` auto-increment | UUIDv4 | UUIDv7 / ULID |
|---|---|---|---|
| Size | 8 bytes | 16 bytes (36 as `char`) | 16 bytes |
| Insert order | Increasing | Random | Time-increasing |
| Client-generated | No | Yes | Yes |
| Leaks | Counts, next id guessable | Nothing | Creation time |
| Merging DBs/shards | Collides | No | No |

## 2. How big is the difference?

- **Small tables**: negligible.
- **Indexes larger than the buffer pool** (tens of millions of rows): UUIDv4 can make inserts **several times slower** and indexes **about twice as big** from fragmentation.
- **PostgreSQL** suffers less (an unordered heap), but the PK index has the same problem.

## 3. How do you store and generate UUIDs?

- **Store as binary**: `uuid` in PostgreSQL, `BINARY(16)` in MySQL (`UUID_TO_BIN(uuid, 1)` reorders the time bits for v1).
- **Generate v7**: PostgreSQL 18 has built-in `uuidv7()`; Java uses a library like `uuid-creator`; Hibernate 7 has `@UuidGenerator(style = UuidGenerator.Style.VERSION_7)`.
- **A hard-to-guess public id with a compact PK**: an internal `bigint` PK + a `public_id` UUID column with a unique index.

## Summary

- UUIDv4 fragments the B+tree and slows down once indexes exceed RAM.
- InnoDB is hit hardest because of the clustered PK.
- `bigint` by default; UUIDv7/ULID when distributed.
- Store UUIDs as binary, not `VARCHAR(36)`.
- UUIDv7 reveals the creation time.

## Follow-up questions

- **Generating ids in a distributed system?** UUIDv7, Snowflake (timestamp + node + sequence), or allocating id ranges in blocks.
- **Is `UuidGenerator.Style.TIME` v7?** No, it's UUID v1.
- **Trap:** Storing UUIDs as `VARCHAR(36)`: more than twice the space and slower comparisons than binary.
