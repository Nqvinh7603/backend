---
title: "When should an attribute go into a JSON column, and when into real columns or tables?"
level: senior
access: pro
order: 240
subtopic: schema-patterns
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
---

## Short answer

**JSON** suits **sparse** attributes that vary by record type and are **read with the whole record**. Any field that enters `WHERE`, JOIN, `ORDER BY` or needs a constraint should **become a real column or table**.

```mermaid
flowchart TD
  A["New attribute"] --> J["jsonb column"]
  J -->|"filtered sometimes"| X["Expression / GIN index<br/>generated column"]
  X -->|"WHERE, JOIN, sort,<br/>needs constraint"| R["Real column or table"]
```

**3 points to say:**

1. **JSON** for sparse attributes read with the record; fields in `WHERE`/JOIN/sort or needing constraints **become columns**.
2. In between: **expression indexes, GIN, generated columns**; PostgreSQL uses **`jsonb`**, not `json`.
3. "Use JSON to avoid `ALTER TABLE`" is outdated: **adding a column is no longer expensive**.

## 1. What's the upgrade path from JSON to columns?

```sql
-- Occasional filter: expression index
CREATE INDEX ON product ((attrs->>'brand'));

-- "Contains" queries: GIN
CREATE INDEX ON product USING gin (attrs jsonb_path_ops);
SELECT * FROM product WHERE attrs @> '{"color":"red"}';

-- Main filter: a generated column (MySQL 8 has them too)
ALTER TABLE product ADD COLUMN brand text
  GENERATED ALWAYS AS (attrs->>'brand') STORED;   -- PG 18 defaults to VIRTUAL; say STORED
```

## 2. What does JSON cost?

- **No types, `NOT NULL` or FKs** per field; a misspelled key goes unnoticed.
- **No planner statistics** inside JSON, so row estimates are poor.
- **Updating one field rewrites the whole value** (and the whole row under PostgreSQL MVCC); large documents get TOASTed.
- **GIN slows writes** noticeably.

## 3. Tag array + GIN or a many-to-many table?

| Aspect | `tags text[]` + GIN | M:N table |
|---|---|---|
| Reads | Fast, no JOIN | Needs a JOIN |
| FK | No | Yes |
| Renaming a tag | Rewrite every row (~300 ms measured) | Update one row (~2 ms) |
| Writes, portability | Slower, tied to PostgreSQL | Standard |

The array fits when tags are **almost immutable** and reads dominate.

## 4. Is "use JSON to avoid `ALTER TABLE`" still true?

**No.** Adding a nullable column or one with a constant default is a **metadata-only change**, nearly instant: `ALGORITHM=INSTANT` in MySQL 8, PostgreSQL 11+.

## Follow-up questions

- **How is `jsonb` different from `json`?** `jsonb` is binary, indexable and drops duplicate keys; `json` stores the text verbatim.
- **Where do you validate JSON structure?** In the app (JSON Schema) or with `CHECK (jsonb_typeof(...))`.
- **How do you know a field should become a column?** When it starts appearing in the query log.
- **Trap:** "With `jsonb` you don't need normalization." JSON suits the sparse part; it doesn't replace the relational model.
