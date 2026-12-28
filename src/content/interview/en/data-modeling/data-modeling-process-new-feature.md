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

Start from the queries: list the main reads and writes with their frequency and target latency. Then build the tables, normalize to 3NF and check the indexes.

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

## 1. From a list of queries to tables and indexes

The feature is a feed by country. First write down "get the 20 newest posts by authors in Vietnam", with how often it runs and how long it may take. Tables and indexes follow from that:

1. List reads, writes, frequency and target latency.
2. Group fields into entity tables, N–N join tables and lookups.
3. Normalize to 3NF.
4. Choose a key for each table.
5. Check every hot query against the indexes.

## 2. A primary key should be a value that never changes

An IATA airport code such as `SGN` is short, stable and readable, so it works as a primary key. A flight number repeats every day, and the departure time moves when there is a delay. So the flight table uses a generated `id` plus `UNIQUE (flight_no, departure_date)`.

When a primary key changes value, every row that references it has to change too.

## 3. Denormalize when the filter and the sort are on two tables

The feed above filters on the author table but sorts by `created_at` on the post table, so no single index covers it. Copy the country into `post.author_country`, index `(author_country, created_at)`, and the DB reads the first 20 rows directly.

Do this only when the source data rarely changes, with a single sync mechanism and a reconciliation job.

## Follow-up questions

- **What do you check before signing off on a schema?** Indexes for hot queries, data volume in 1–3 years, `UNIQUE` and `CHECK` for business rules.
- **How do you prove denormalizing is worth it?** Compare latency and pages read before and after.
- **Trap:** Copying a column for speed and forgetting to sync it. An author moves country, and their old posts still show up in the previous country's feed.
