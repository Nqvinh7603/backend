---
title: "Auto-increment, UUIDv4 or UUIDv7/ULID as primary key, and why does UUIDv4 slow InnoDB down?"
level: mid
access: pro
order: 150
subtopic: schema-basics
tags: [primary-key, uuid, innodb]
posts: [database-phan-3, database, index-ben-trong-b-tree-clustered-heap]
related: [clustered-index-vs-heap-table, primary-key-vs-unique-key, how-database-index-works-btree]
quiz:
  question: "A large InnoDB table uses UUIDv4 as the primary key; inserts slow down once the index outgrows RAM. Why?"
  options:
    - "Comparing 16-byte UUIDs is slower than numbers, so CPU becomes the bottleneck"
    - "InnoDB locks the whole table when the primary key is not increasing"
    - "Random keys land anywhere in the B+tree: page splits and random disk writes"
    - "UUIDv4 often collides, so the DB re-checks uniqueness many times"
  answer: 2
  why: "InnoDB's PK is the clustered index, so random inserts load and split pages all over the tree. Increasing keys (bigint, UUIDv7) always append at the end; CPU comparison cost is not the main issue."
---

## Short answer

**UUIDv4 is random**, so every insert lands at **any position** in the B+tree: constant page splits, random disk writes; **InnoDB suffers most** because the PK is the clustered index. Default to a **`bigint` identity**; for distributed ids use **UUIDv7/ULID**.

```mermaid
flowchart TD
  I["INSERT new id"] --> T{"Id type?"}
  T -->|"bigint, UUIDv7"| E["Append to last page<br/>full, sequential"]
  T -->|"UUIDv4"| R["Any page"]
  R --> S["Constant page splits<br/>index nearly 2x larger"]
```

**3 points to say:**

1. **UUIDv4 fragments the B+tree**, slow once the index exceeds RAM; **InnoDB** suffers most since the clustered PK sits in every secondary index.
2. Default to **`bigint`**; for client-side or distributed generation use **UUIDv7/ULID** (time prefix, nearly increasing), which do reveal creation time.
3. Store UUIDs as **binary** (`BINARY(16)`/`uuid`), not `VARCHAR(36)`.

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

## Follow-up questions

- **Generating ids in a distributed system?** UUIDv7, Snowflake (timestamp + node + sequence), or allocating id ranges in blocks.
- **Is `UuidGenerator.Style.TIME` v7?** No, it's UUID v1.
- **Trap:** Storing UUIDs as `VARCHAR(36)`: more than twice the space and slower comparisons than binary.
