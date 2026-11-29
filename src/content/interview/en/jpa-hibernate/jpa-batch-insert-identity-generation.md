---
title: "How do you insert or process millions of rows fast with JPA? Why does IDENTITY disable batch inserts?"
level: senior
access: pro
order: 470
subtopic: queries-performance
tags: [batch, performance, id-generation]
posts: [orm-va-jpa, jpa-persistence-context-va-n-plus-1]
related: [jpa-persistence-context-first-level-cache, jpa-dirty-checking-flush-commit]
---

## Short answer

Turn on **JDBC batching** (`hibernate.jdbc.batch_size=50`, `order_inserts=true`), use **`SEQUENCE`** ids with an `allocationSize` instead of `IDENTITY`, and **`flush()` + `clear()` per batch** so the persistence context stays small. `IDENTITY` forces Hibernate to INSERT each row immediately to get the DB-generated id, so **batching is disabled**. For millions of rows, skip the ORM: `JdbcTemplate.batchUpdate`, `COPY` (PostgreSQL), `LOAD DATA` (MySQL).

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

## Summary

- Turn on `batch_size` and `order_inserts`.
- Use `SEQUENCE` or UUIDs, not `IDENTITY`.
- `flush()` + `clear()` every batch.
- Millions of rows: JDBC batch or `COPY`/`LOAD DATA`.

## Follow-up questions

- **The batch job needs restart and skipping bad rows?** Spring Batch with a chunk-oriented step.
- **Can a big job share the API's connection pool?** Better to separate them so the job can't grab every connection.
- **How do you confirm batching really happens?** JDBC driver logs or datasource-proxy: you see many rows sent in one call.
- **Trap:** "`saveAll()` is a batch insert." It just calls `save` in a loop; batching depends on JDBC settings and the id strategy.

::::deep[UUIDv7 in Hibernate and PostgreSQL]
Hibernate offers `@UuidGenerator(style = UuidGenerator.Style.VERSION_7)` to generate UUIDv7 in the app. PostgreSQL 18 adds a `uuidv7()` function if you want the DB to generate them. A UUIDv7 starts with a timestamp, so new rows land at the end of the index like an increasing id, while random UUIDv4s keep splitting index pages.
::::
