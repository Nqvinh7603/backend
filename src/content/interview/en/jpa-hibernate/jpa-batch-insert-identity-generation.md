---
title: "How do you insert or process millions of rows fast with JPA? Why does IDENTITY disable batch inserts?"
level: senior
access: max
order: 560
subtopic: queries-performance
tier: extended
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
  wrong:
    - "That is what you get with `SEQUENCE`. With `IDENTITY`, Hibernate turns batching off because it needs the id right after each INSERT."
    - "Hibernate does not merge entities into one multi-row INSERT; a JDBC batch sends many statements in one round trip."
    - "The app starts normally; `batch_size` just silently has no effect on INSERTs that use `IDENTITY`."
---

## Short answer

Set `hibernate.jdbc.batch_size=50`, use `SEQUENCE` ids, and call `flush()` and `clear()` after each chunk. `IDENTITY` makes Hibernate INSERT every row at once to get its id, so batching is lost.

```mermaid
flowchart TD
  P["persist each entity"] --> I{"Id strategy?"}
  I -->|"IDENTITY"| N["INSERT row by row<br/>no batch"]
  I -->|"SEQUENCE / UUID"| B["group 50 statements<br/>one round trip"]
  B --> F["flush + clear each chunk"]
```

**3 points to say:**

1. `saveAll()` alone is not a batch insert.
2. Use `SEQUENCE` or UUIDv7, not `IDENTITY`.
3. For millions of rows use `COPY` or `JdbcTemplate.batchUpdate`.

## 1. A growing persistence context slows the import down

A 1-million-row import starts fast, gets slower and slower, then runs out of memory. Every entity you `persist` stays in the persistence context, and each flush has to go through all of them looking for changes. So every 50 rows, write to the DB and clear the context:

```java
for (int i = 0; i < rows.size(); i++) {
    em.persist(toEntity(rows.get(i)));
    if (i % 50 == 49) { em.flush(); em.clear(); }   // write to the DB, drop 50 entities from the context
}
```

## 2. `IDENTITY` has no id until the INSERT has run

Hibernate needs the id as soon as you call `persist`. With an auto-increment column only the DB knows it, and only after the INSERT, so each statement goes alone and `batch_size` has no effect.

`SEQUENCE` with `allocationSize = 50` fetches 50 ids in one call, and then 50 INSERTs can be grouped. UUIDv7 generated in the app can be grouped too, and being time-ordered it keeps the index compact. On PostgreSQL, go with `SEQUENCE`.

MySQL has no sequences, so run large imports through plain JDBC batch with `rewriteBatchedStatements=true`. If inserts of several entity types are interleaved, also set `hibernate.order_inserts=true` so the batches aren't cut short.

## 3. When to skip JPA and use `COPY`

Rough figures, depending on the machine: single statements with autocommit reach 1–3 thousand rows/s, JDBC batch 10–50 thousand, PostgreSQL `COPY` hundreds of thousands. If the data only has to land in a table and needs no entity logic, use `COPY`.

## Follow-up questions

- **What about reading big batches?** Read by keyset (`where id > :last limit 1000`), not `OFFSET`, and commit per chunk.
- **How do you know batching really works?** Turn on driver logs or datasource-proxy and check that one send carries many rows.
- **Trap:** `saveAll()` just calls `save` in a loop. Without `batch_size`, or with `IDENTITY`, 10,000 entities still mean 10,000 sends.
