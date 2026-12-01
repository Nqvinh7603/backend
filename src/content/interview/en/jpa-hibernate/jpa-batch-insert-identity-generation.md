---
title: "How do you insert or process millions of rows fast with JPA? Why does IDENTITY disable batch inserts?"
level: senior
access: pro
order: 550
subtopic: queries-performance
tags: [batch, performance, id-generation]
posts: [orm-va-jpa, jpa-persistence-context-va-n-plus-1]
related: [jpa-persistence-context-first-level-cache, jpa-dirty-checking-flush-commit]
quiz:
  question: "`hibernate.jdbc.batch_size=50` is set and the entity uses `GenerationType.IDENTITY`. How are INSERTs sent when you `saveAll()` 10,000 entities?"
  options:
    - "200 batches of 50 INSERTs each"
    - "One INSERT at a time, since it must INSERT to learn the id"
    - "A single multi-row INSERT statement"
    - "Startup fails because `IDENTITY` is incompatible with `batch_size`"
  answer: 1
  why: "With `IDENTITY` the id exists only after the INSERT, so Hibernate inserts each row immediately and batching is off. Use `SEQUENCE` with `allocationSize` for batching to work."
---

## Short answer

Turn on **JDBC batching** (`hibernate.jdbc.batch_size=50`, `order_inserts=true`), use a **`SEQUENCE`** id instead of `IDENTITY`, and **`flush()` + `clear()` per chunk**. `IDENTITY` forces Hibernate to INSERT each row immediately to get its id, so **batching is turned off**.

```mermaid
flowchart TD
  P["persist each entity"] --> I{"Id strategy?"}
  I -->|"IDENTITY"| N["INSERT row by row<br/>no batching"]
  I -->|"SEQUENCE or UUID"| B["group 50 statements<br/>one JDBC batch"]
  B --> F["flush + clear per chunk"]
  F --> C["context stays small"]
```

**3 points to say:**

1. Turn on **`batch_size`** + **`order_inserts`**; `saveAll()` by itself is **not** a batch insert.
2. Use **`SEQUENCE`** with `allocationSize` or **UUIDv7**, not `IDENTITY`; **`flush()` + `clear()`** each chunk to avoid OOM.
3. For millions of rows, skip the ORM: **`JdbcTemplate.batchUpdate`**, **`COPY`** (PostgreSQL) or `LOAD DATA` (MySQL).

## 1. Why does a 1-million-row job run out of memory and slow down?

Every persisted entity **stays in the first-level cache**. Each flush makes dirty checking walk the whole context: later batches get slower, then the heap runs out.

```java
for (int i = 0; i < rows.size(); i++) {
    em.persist(toEntity(rows.get(i)));
    if (i % 50 == 49) { em.flush(); em.clear(); }   // context stays small
}
```

## 2. How do you choose the id strategy?

| Strategy | Batch insert | Note |
|---|---|---|
| `IDENTITY` (auto increment) | No, through Hibernate | Simple |
| `SEQUENCE` + pooled (`allocationSize = 50`) | Yes | One sequence call hands out 50 ids; the default on PostgreSQL |
| App-generated UUID | Yes | Use UUIDv7 (time-ordered) so the B-tree doesn't fragment like with UUIDv4 |

MySQL has no sequences: `IDENTITY` for single writes, and big imports through JDBC batches with **`rewriteBatchedStatements=true`**.

## 3. What about reading large batches?

- **Stream/cursor**: `Stream<T>` with a fetch size, `ScrollableResults`.
- **Keyset**: `where id > :last order by id limit 1000`, not `OFFSET`.
- **Commit per batch** so the transaction isn't too long.

## 4. How fast can it get?

Ballpark numbers (hardware-dependent):

| Approach | Throughput |
|---|---|
| One statement at a time, autocommit | ~1–3 thousand rows/s |
| JDBC batch | 10–50 thousand rows/s |
| `COPY` | Hundreds of thousands of rows/s |

## Follow-up questions

- **The batch job needs restart and skipping bad rows?** Spring Batch with a chunk-oriented step.
- **Can a big job share the API's connection pool?** Better to separate them so the job can't grab every connection.
- **How do you confirm batching really happens?** JDBC driver logs or datasource-proxy: you see many rows sent in one call.
- **Trap:** "`saveAll()` is a batch insert." It just calls `save` in a loop; batching depends on JDBC settings and the id strategy.

::::deep[UUIDv7 in Hibernate and PostgreSQL]
Hibernate offers `@UuidGenerator(style = UuidGenerator.Style.VERSION_7)` to generate UUIDv7 in the app. PostgreSQL 18 adds a `uuidv7()` function if you want the DB to generate them. A UUIDv7 starts with a timestamp, so new rows land at the end of the index like an increasing id, while random UUIDv4s keep splitting index pages.
::::
