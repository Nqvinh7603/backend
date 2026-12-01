---
title: "How do you start designing the schema for a new feature?"
level: mid
access: pro
order: 160
subtopic: schema-basics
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
---

## Short answer

**Start from the queries, not the tables**: list the main reads/writes with their **frequency** and **latency target**, then build tables, **normalize to 3NF** and check indexes.

```mermaid
flowchart TD
  A["List access patterns"] --> B["Group into entities"]
  B --> C["Normalize to 3NF"]
  C --> D["Choose keys"]
  D --> E{"Hot query<br/>has an index?"}
  E -->|"not enough"| F["Deliberate<br/>denormalization"]
```

**3 points to say:**

1. **Queries first, tables second**: each query with its frequency and latency target.
2. **3NF as the baseline**; natural keys only when short and stable, otherwise **surrogate + unique**.
3. Every hot query needs an index; **denormalization** needs measurements and a sync mechanism.

## 1. What are the steps in order?

1. **List access patterns**: reads, writes, frequency, latency target.
2. **Group fields into entities**, classify tables.
3. **Normalize to 3NF**.
4. **Pick keys** for each table.
5. **Check each hot query** against indexes; where it fails, consider denormalizing.

## 2. How do you classify tables?

| Type | Traits | Example |
|---|---|---|
| Entity | Identity, lifecycle, `status` changes over time | Orders, posts |
| Relation | Many-to-many link, composite PK | `(user_id, course_id)` |
| Config/catalog | Rarely changes, no real lifecycle | Countries, currencies |

Entities get surrogate keys and full audit columns; catalogs suit natural keys and app-side caching.

## 3. Natural or surrogate key?

Decide by **the nature of the data**:

- **IATA airport codes**: short, stable, meaningful to external systems: a good PK, no JOIN just to show the code.
- **Flights**: the flight number repeats daily, times change with delays: use `id` + `UNIQUE (flight_no, departure_date)`.

A value that **can change** shouldn't be a PK referenced by millions of rows.

## 4. When do you denormalize?

The sign: a hot query **filters on one table and sorts on another**, so no composite index serves it fully. Example, a feed by author's country: add `post.author_country` + an index on `(author_country, created_at)`, dropping from over 100,000 buffers to a few dozen.

Conditions:

- The source data **rarely changes**.
- **One** sync mechanism (same transaction, trigger or event).
- A **reconciliation job**.

## Follow-up questions

- **Checklist before signing off?** Indexes for hot queries; data volume after 1–3 years; which columns are nullable and why; `UNIQUE`/`CHECK` for business rules; how to migrate when it changes.
- **When do you add a redundant column?** Answer with an example with before/after numbers (buffers, latency).
- **Trap:** Maximum normalization is always right, or denormalizing "for speed" with no mechanism to keep it in sync.
