---
title: "How do you start designing the schema for a new feature?"
level: mid
access: pro
order: 160
subtopic: schema-basics
tier: extended
tags: [data-modeling, normalization, schema]
posts: [quy-trinh-data-modeling-va-table-template, thiet-ke-database-dat-ve-may-bay]
related: [foreign-keys-and-relationship-tables, audit-columns-soft-delete-triggers, json-column-vs-relational-columns]
quiz:
  question: "When starting the schema for a new feature, what should you do first?"
  options:
    - "List the main read/write queries with their frequency and target latency"
    - "Draw an ERD of every entity, then think about queries"
    - "Denormalize up front so you never need JOINs later"
    - "Index every column so any query will be fast"
  answer: 0
  why: "Queries determine which tables and indexes you need, so they come first. Drawing tables first often gives a tidy schema that does not serve the hot read paths; denormalize only after measuring."
  wrong:
    - "An ERD shows what data exists, not how it is read; you can end up with a neat schema that fails the hot read path."
    - "Denormalizing adds redundant data to keep in sync; do it only after measuring that the JOIN is the slow part."
    - "Every index slows all writes and takes space. Without knowing the queries, you cannot know which indexes you need."
---

## Short answer

**Start from queries, not tables**: list the main reads and writes with their **frequency** and **target latency**, then build tables, **normalize to 3NF** and check indexes.

```mermaid
flowchart TD
  A["List access patterns"] --> B["Group into entities"]
  B --> C["Normalize to 3NF"]
  C --> D["Choose keys"]
  D --> E{"Hot query<br/>has an index?"}
  E -->|"not enough"| F["Deliberate<br/>denormalization"]
```

**3 points to say:**

1. Queries first, tables second.
2. 3NF as the base.
3. Denormalize only with measurements.

## 1. What are the steps in order?

Like designing a kitchen: first ask what dishes the family cooks and for how many, then choose cupboards and stoves.
1. List reads, writes, frequency, target latency.
2. Group fields into tables: entities (with a lifecycle), N–N join tables, rarely-changing lookups.
3. Normalize to 3NF.
4. Choose a key for each table.
5. Check every hot query against indexes.

## 2. Natural key or generated key?

- **IATA airport code**: short, stable, meaningful: a good primary key.
- **A flight**: the number repeats daily, times change with delays: use a generated `id` + `UNIQUE (flight_no, departure_date)`.

A value that **can change** shouldn't be a primary key referenced by millions of rows.

## 3. When do you denormalize?

When a hot query **filters on one table and sorts on another** and no index serves it fully. Example: a feed by author country: add `post.author_country` + index `(author_country, created_at)`.

Conditions:
- the source data rarely changes;
- **one** sync mechanism only;
- a reconciliation job.

## Follow-up questions

- **Checklist before signing off?** Indexes for hot queries, data volume in 1–3 years, `UNIQUE`/`CHECK` for business rules.
- **How do you prove denormalization is worth it?** Latency and pages read, before and after.
- **Trap:** denormalizing "for speed" without a way to keep copies in sync.
