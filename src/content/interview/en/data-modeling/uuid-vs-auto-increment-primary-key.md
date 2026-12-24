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
  wrong:
    - "Comparing 16 bytes costs a little more, but it does not explain a slowdown that starts once the index outgrows RAM; that is disk I/O."
    - "InnoDB locks rows whether keys are increasing or random; it never locks the whole table over primary key order."
    - "UUIDv4 has 122 random bits, so collisions practically never happen; each insert checks uniqueness once."
---

## Short answer

**UUIDv4 is random**, so each insert lands **anywhere** in the index tree: constant page splits and random disk writes. Default to an **auto-increment `bigint`**; if ids are generated in many places, use **UUIDv7**.

```mermaid
flowchart TD
  I["INSERT new id"] --> T{"Id type?"}
  T -->|"bigint, UUIDv7"| E["Append to last page<br/>full, sequential"]
  T -->|"UUIDv4"| R["Any page"]
  R --> S["Constant page splits<br/>pages only about 70% full"]
```

**3 points to say:**

1. UUIDv4 fragments the index.
2. UUIDv7 increases with time.
3. Store UUIDs as binary.

## 1. Why does UUIDv4 slow InnoDB down?

Like shelving books in order: new books always go at the end and it's quick; insert them in the middle and the whole row shifts, and full shelves get split.

InnoDB stores the whole table in primary-key order (a clustered index). Random keys load and split pages all over the tree; once the index exceeds RAM, inserts can be **several times slower**, and pages end up only about 70% full, so the index is **noticeably bigger**. PostgreSQL suffers less, but its primary-key index still does.

## 2. Comparing the three id types?

| Criterion | auto-increment `bigint` | UUIDv4 | UUIDv7 |
|---|---|---|---|
| Size | 8 bytes | 16 bytes | 16 bytes |
| Insert order | increasing | random | increasing with time |
| Generated on client | no | yes | yes |
| Leaks information | next id guessable | no | creation time |

## 3. Storing and generating UUIDs?

- **Store as binary**: `uuid` in PostgreSQL, `BINARY(16)` in MySQL; `VARCHAR(36)` takes over twice the space.
- **Generating v7**: PostgreSQL 18 has `uuidv7()`; Hibernate 7 has `@UuidGenerator(style = UuidGenerator.Style.VERSION_7)`.
- For hard-to-guess public ids: an internal `bigint` primary key + a `public_id` UUID column with a unique index.

## Follow-up questions

- **Generating ids in a distributed system?** UUIDv7, or Snowflake (time + machine id + sequence).
- **Is `UuidGenerator.Style.TIME` v7?** No, that's UUID v1.
- **Trap:** storing UUIDs as `VARCHAR(36)`: more than twice the space and slower comparisons than binary.
