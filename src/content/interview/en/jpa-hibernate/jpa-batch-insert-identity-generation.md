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

Turn on **JDBC batching** (`hibernate.jdbc.batch_size=50`), use **`SEQUENCE`** ids instead of `IDENTITY`, and **`flush()` + `clear()` per chunk**. `IDENTITY` forces Hibernate to INSERT each row immediately to get its id, so **batching is switched off**.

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

## 1. Why does a 1-million-row job slow down and run out of memory?

Like stuffing letters into a bag you never empty: every saved entity **stays in the persistence context** (the session's in-memory cache), and each flush walks the whole bag again.

```java
for (int i = 0; i < rows.size(); i++) {
    em.persist(toEntity(rows.get(i)));
    if (i % 50 == 49) { em.flush(); em.clear(); }   // empty the bag every 50 rows
}
```

## 2. Which id type should you pick?

| Id type | Batch insert | Note |
|---|---|---|
| `IDENTITY` (auto increment) | No | simple |
| `SEQUENCE`, `allocationSize = 50` | Yes | one call gets 50 ids |
| UUIDv7 generated in the app | Yes | time-ordered, keeps the index compact |

MySQL has no sequences: large imports go straight through JDBC batch with `rewriteBatchedStatements=true`. When inserts of several entity types interleave, add `hibernate.order_inserts=true` or the batches get cut short.

## 3. How fast can it get?

| Approach | Rough speed |
|---|---|
| One statement each, autocommit | 1–3 thousand rows/s |
| JDBC batch | 10–50 thousand rows/s |
| `COPY` (PostgreSQL) | hundreds of thousands of rows/s |

## Follow-up questions

- **What about reading big batches?** Read by keyset (`where id > :last limit 1000`), not `OFFSET`, and commit per chunk.
- **How do you know batching really works?** Turn on driver logs or datasource-proxy: one round trip carries many rows.
- **Trap:** "`saveAll()` is a batch insert." It just calls `save` in a loop; batching depends on config and the id type.
