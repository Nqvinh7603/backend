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

**JSON** fits **sparse** attributes that differ by record type and are read with the whole record. Any field used in `WHERE`, JOINs, sorting or needing a constraint **becomes a real column or table**.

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

## 1. When does JSON fit?

Like the "notes" box on a form: everyone writes something different and you only read it when opening the file. Once people keep asking "filter by this field", it deserves its own box.

Example: phones have `ram`, shirts have `size`; put them in `attrs jsonb` instead of hundreds of empty columns.

## 2. How do you move from JSON to a column?

```sql
-- filtered sometimes: an expression index
CREATE INDEX ON product ((attrs->>'brand'));
-- now a main filter: a generated column (MySQL 8 has them too)
ALTER TABLE product ADD COLUMN brand text
  GENERATED ALWAYS AS (attrs->>'brand') STORED;   -- PostgreSQL rewrites the table under an exclusive lock
```

PostgreSQL uses **`jsonb`** (binary, indexable), not `json`. The DB **doesn't auto-index** keys inside JSON.

## 3. What does JSON cost?

- No types, no `NOT NULL`, no FKs per field; a misspelled key goes unnoticed.
- The DB has no statistics inside JSON, so query estimates are poor.
- Changing one field rewrites the whole value.

The old reason "use JSON to avoid `ALTER TABLE`" is outdated: adding a nullable column is near-instant in MySQL 8 and PostgreSQL 11+.

## Follow-up questions

- **Where do you validate JSON structure?** In the app (JSON Schema) or with a `CHECK` in the DB.
- **How do you know a field should become a column?** When it keeps showing up in the slow-query log.
- **Trap:** "We have `jsonb`, so no need to normalize." JSON suits sparse parts; it doesn't replace a relational model.
