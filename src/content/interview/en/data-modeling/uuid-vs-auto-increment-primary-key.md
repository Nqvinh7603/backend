---
title: "Auto-increment, UUIDv4 or UUIDv7/ULID as primary key, and why does UUIDv4 slow InnoDB down?"
level: senior
access: pro
order: 360
tags: [primary-key, uuid, innodb]
posts: [database-phan-3, database, index-ben-trong-b-tree-clustered-heap]
related: [clustered-index-vs-heap-table, primary-key-vs-unique-key, how-database-index-works-btree]
---

## Short answer

UUIDv4 is fully random, so every insert lands at an arbitrary spot in the B+tree: constant page splits, pages only ~50–70% full, a working set that no longer fits the buffer pool, and random disk writes. InnoDB suffers more because the PK is the clustered index and is copied into every secondary index. My default is a `bigint` identity; when IDs must be generated client-side or in a distributed way, I use UUIDv7/ULID — time-prefixed and therefore nearly monotonic.

## Deep dive

| | `bigint` auto-increment | UUIDv4 | UUIDv7 / ULID |
|---|---|---|---|
| Size | 8 bytes | 16 bytes (36 as `char`) | 16 bytes |
| Insert order | Increasing | Random | Increasing by time |
| Client-generated | No | Yes | Yes |
| Information leak | Guessable count and next id | None | Reveals creation time |
| Merging DBs/shards | Collisions | None | None |

For small tables the difference is negligible. Once the index outgrows the buffer pool (tens of millions of rows), UUIDv4 can cut insert throughput several times and make the index ~2x larger through fragmentation; PostgreSQL is hit less (the heap is unordered) but its PK index has the same problem.

Practical choices:

- Store UUIDs in binary: `uuid` in PostgreSQL, `BINARY(16)` in MySQL (`UUID_TO_BIN(uuid, 1)` swaps the time bits for v1).
- Want hard-to-guess public IDs with a compact PK: internal `bigint` PK + a `public_id` UUID column with a unique index.
- PostgreSQL 18 ships `uuidv7()`; in Java use a library such as `uuid-creator`, and Hibernate 7 has `@UuidGenerator(style = UuidGenerator.Style.VERSION_7)` (`TIME` is a version-1 style UUID, not v7).

## Tips & follow-ups

- Explaining the mechanism (page splits, buffer pool) rather than just "UUIDs are slow" is the senior answer.
- Follow-up: "Generating IDs in a distributed system?" → UUIDv7, Snowflake (timestamp + node + sequence), or block-allocated ID ranges.
- Mention that UUIDv7 leaks creation time if the id is public.
- **Common misconception:** storing UUIDs as `VARCHAR(36)` — more than double the space and slower comparisons than binary.
