---
title: "How do you start designing the schema for a new feature?"
level: mid
access: pro
order: 1070
tags: [data-modeling, normalization, schema]
posts: [quy-trinh-data-modeling-va-table-template, thiet-ke-database-dat-ve-may-bay]
related: [foreign-keys-and-relationship-tables, audit-columns-soft-delete-triggers, json-column-vs-relational-columns]
---

## Short answer

Start from queries, not tables: list the main reads and writes, each with frequency and a latency target. Then group fields into entities, classify tables (entity, relation, support, config), normalize to 3NF as the baseline, pick keys, and check every hot query against an index that can serve it. Only where no index can serve it do you denormalize deliberately.

## Deep dive

### Classifying tables

- **Entity**: has identity and a lifecycle, a `status` that changes over time (orders, posts). Surrogate key, full audit columns.
- **Relation**: N–N links, composite PK.
- **Config/catalog**: rarely changes, no meaningful lifecycle (countries, currencies); suits natural keys and application-level caching.

### Natural vs surrogate keys

Decide by the data's properties: an IATA airport code is short, stable and meaningful to external systems, so it makes a good PK and avoids JOINs just to display the code. A flight number repeats daily and departure times shift with delays, so use an auto-increment `id` + `UNIQUE (flight_no, departure_date)`. Values that can change should not be a PK referenced by millions of rows.

### Deliberate denormalization

The signal: a hot query filters on one table but sorts on another, so no composite index serves it fully. Example: a feed by author country — adding `post.author_country` with index `(author_country, created_at)` cut reads from over 100,000 buffers to a few dozen. Conditions: the source rarely changes, there is **one** sync mechanism (same transaction, trigger or event), and a reconciliation job.

### Checklist before you commit

Every hot query has an index; data volume after 1–3 years; which columns are nullable and why; `UNIQUE`/`CHECK` constraints for business rules; how you will migrate when it changes.

## Tips & follow-ups

- Follow-up: "When do you add a redundant column?" — answer with an example and before/after numbers (buffers, latency).
- Senior point: record access patterns in the design doc; the schema is reviewed together with the query list.
- Express business rules as DB constraints, not only in code.
- **Common misconception:** maximum normalization is always right, or denormalizing "for speed" without a mechanism to keep copies in sync.
