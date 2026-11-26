---
title: "How do you insert or process millions of rows fast with JPA? Why does IDENTITY disable batch inserts?"
level: senior
access: pro
order: 150
tags: [batch, performance, id-generation]
posts: [orm-va-jpa, jpa-persistence-context-va-n-plus-1]
related: [jpa-persistence-context-first-level-cache, jpa-dirty-checking-flush-commit]
---

## Short answer

Enable JDBC batching (`hibernate.jdbc.batch_size=50`, `order_inserts=true`), use `SEQUENCE` ids with an `allocationSize` instead of `IDENTITY`, and `flush()` + `clear()` per batch so the persistence context doesn't grow. `IDENTITY` forces Hibernate to INSERT each row immediately to get the database-generated id, so batching is disabled. For millions of rows, skip the ORM: `JdbcTemplate.batchUpdate`, `COPY` (PostgreSQL) or `LOAD DATA` (MySQL).

## Deep dive

A JPA batch job over 1 million rows runs out of memory and slows down over time because every loaded/persisted entity stays in the first-level cache; each flush dirty-checks the whole context, so it gets slower and slower until the heap is exhausted.

```java
for (int i = 0; i < rows.size(); i++) {
    em.persist(toEntity(rows.get(i)));
    if (i % 50 == 49) { em.flush(); em.clear(); }
}
```

Choosing an id strategy:

- `IDENTITY` (auto increment): simple, but no Hibernate batch inserts.
- `SEQUENCE` + pooled optimizer (`allocationSize = 50`): one sequence call yields 50 ids, batches well. The default on PostgreSQL.
- UUID: generated in the app, no round trip; use UUIDv7 (time-ordered) to avoid the B-tree fragmentation of UUIDv4.
- MySQL has no sequences: keep `IDENTITY` for single-row writes and send big imports through JDBC batches with `rewriteBatchedStatements=true`.

Reading large sets: stream with a cursor (`Stream<T>` with a fetch size, `ScrollableResults`) or keyset pagination (`where id > :last order by id limit 1000`) rather than `OFFSET`. Commit per batch so transactions don't grow too long.

## Tips & follow-ups

- Ballpark numbers: row-by-row autocommit inserts ~1–3k rows/s; JDBC batches 10–50k rows/s; `COPY` hundreds of thousands of rows/s (hardware-dependent).
- Senior angle: Spring Batch chunk-oriented steps for restart/skip; keep jobs off the API's connection pool.
- **Common misconception:** `saveAll()` is a batch insert. It just calls `save` in a loop; batching depends on JDBC settings and the id strategy.
