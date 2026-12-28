---
status: hidden
title: "When should an attribute go into a JSON column, and when into real columns or tables?"
level: senior
access: pro
order: 240
subtopic: schema-patterns
tier: extended
tags: [json, jsonb, schema, gin-index]
posts: [json-ddl-online-kieu-du-lieu-va-view, data-modeling-case-study-da-ngon-ngu-sap-xep-lich]
related: [sql-data-types-money-int-varchar, multi-language-content-schema, online-ddl-schema-migration-production]
quiz:
  question: "Attribute `brand` lives in a JSON column and is now filtered in `WHERE` and sorted on a heavily used list page. What should you do?"
  options:
    - "Keep it in JSON, since adding a column needs a costly `ALTER TABLE`"
    - "Switch from `jsonb` to `json` so reads get faster"
    - "Leave it, since the DB auto-indexes every key inside JSON"
    - "Move `brand` into a real column (or generated column) with an index"
  answer: 3
  why: "Fields used in `WHERE`, JOINs or sorting should be indexed, constrained columns. Adding a column is no longer expensive; `json` is slower than `jsonb`, and the DB does not auto-index JSON keys."
  wrong:
    - "Adding a column is usually cheap today, while filtering and sorting on an unindexed JSON key costs you on every request."
    - "`json` stores the raw text and must be parsed again on every key read, so it is slower than `jsonb`."
    - "The DB indexes no JSON key by itself; you have to create an index on that key or expression yourself."
---

## Short answer

A JSON column fits sparse attributes that differ by record type and are read with the whole record. A field used for filtering, JOINs, sorting or a constraint belongs in a real column.

```mermaid
flowchart TD
  A["New attribute"] --> J["jsonb column"]
  J -->|"filtered sometimes"| X["Expression / GIN index<br/>generated column"]
  X -->|"WHERE, JOIN, sort,<br/>needs constraint"| R["Real column or table"]
```

**3 points to say:**

1. JSON for sparse, rarely filtered data.
2. Filtered or sorted often: make it a column.
3. Adding a column is no longer expensive.

## 1. A `jsonb` column for attributes that vary by product type

The `product` table holds both phones and shirts. Phones have `ram` and shirts have `size`; give each its own column and most values are `NULL`. They are only read with the whole product, so put them in `attrs jsonb`.

On PostgreSQL avoid the `json` type, because it stores the raw text and has to parse it again on every read.

## 2. Moving `brand` from JSON to an indexed generated column

Then the list page needs to filter by `brand`. The DB doesn't index any JSON key by itself, so that filter scans the whole table. For an occasional filter, an expression index is enough. Once `brand` is a main condition, move it to a column and index that column:

```sql
-- filtered sometimes: an expression index
CREATE INDEX ON product ((attrs->>'brand'));
-- now a main filter: a generated column (MySQL 8 has them too)
ALTER TABLE product ADD COLUMN brand text
  GENERATED ALWAYS AS (attrs->>'brand') STORED;   -- PostgreSQL rewrites the table under an exclusive lock
```

This `ALTER` locks the table for the whole rewrite. On a large table, add a plain nullable column, which is near-instant in MySQL 8 and PostgreSQL 11+, then fill it in batches.

## 3. JSON lacks constraints and statistics per key

Write `"brnad"` by mistake and the DB accepts it, because JSON keys have no type, `NOT NULL` or foreign key. The DB also has no statistics per key unless there is an expression index, so it can misjudge row counts and pick a poor plan. In PostgreSQL, changing one key rewrites the whole JSON value.

## Follow-up questions

- **Where do you validate JSON structure?** In the app with JSON Schema, or with a `CHECK` in the DB.
- **When should a key become a column?** When it keeps showing up in the slow-query log.
- **Trap:** Skipping table design because you have `jsonb`. If an order points to its customer through an id inside JSON, no foreign key keeps that id valid.
