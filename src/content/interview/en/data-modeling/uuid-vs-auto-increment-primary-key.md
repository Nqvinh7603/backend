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

Default to an auto-increment `bigint`. If ids are generated in many places, use UUIDv7. UUIDv4 is random, so each insert lands anywhere in the index tree, which means constant page splits and random disk writes.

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

## 1. Why UUIDv4 causes page splits in InnoDB

InnoDB keeps the whole table in primary key order (a clustered index). An auto-increment id is always the largest, so the new row goes to the last page, which is already in RAM.

With UUIDv4 the new row can belong to any page. A full page has to split in two, so over time pages are only about 70% full and the index is noticeably bigger. Once the index exceeds RAM, almost every insert has to read a page from disk first, and inserts can become several times slower.

PostgreSQL suffers less because the table isn't kept in primary key order, but the key's index has the same problem.

## 2. When to use UUIDv7 instead of `bigint`

A `bigint` is only 8 bytes, but you wait for the DB to hand out the number and outsiders can guess the next id. When several services must create ids before inserting, UUIDv7 is worth its 16 bytes: it starts with the time, so new ids still go near the end of the tree. ULID sorts by time in the same way. Both reveal when the row was created.

For public ids that are hard to guess, keep the `bigint` primary key and add a `public_id` UUID column with a unique index.

## 3. Declaring a UUID column and generating UUIDv7

PostgreSQL has a `uuid` type; in MySQL use `BINARY(16)`. The `uuidv7()` function is built in from PostgreSQL 18. In Hibernate 7, put `@UuidGenerator(style = UuidGenerator.Style.VERSION_7)` on the id field.

## Follow-up questions

- **Another way to generate ids in a distributed system?** Snowflake: time, machine id and a sequence number packed into 64 bits.
- **Is `UuidGenerator.Style.TIME` v7?** No, that's UUID v1.
- **Trap:** Storing UUIDs as `VARCHAR(36)`. That is 36 characters instead of 16 bytes, and in InnoDB every secondary index stores another copy of the key.
