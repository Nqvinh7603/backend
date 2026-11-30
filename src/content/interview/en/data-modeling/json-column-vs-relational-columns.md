---
title: "When should an attribute go into a JSON column, and when into real columns or tables?"
level: senior
access: pro
order: 240
subtopic: schema-patterns
tags: [json, jsonb, schema, gin-index]
posts: [json-ddl-online-kieu-du-lieu-va-view, data-modeling-case-study-da-ngon-ngu-sap-xep-lich]
related: [sql-data-types-money-int-varchar, multi-language-content-schema, online-ddl-schema-migration-production]
---

## Short answer

**JSON** suits **sparse** attributes that vary by record type, are **read together with the whole record**, and are only displayed. Once a field shows up in `WHERE`, JOINs, `ORDER BY`, needs constraints or separate updates, or nearly every row has it, **promote it to a real column or table**. In between: a **generated column** or an **expression/GIN index** for a few occasionally filtered fields.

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

## Summary

- JSON for sparse attributes read with the record.
- Fields used in `WHERE`/JOIN/sort or needing constraints: make them columns.
- In between: expression index, GIN, generated column.
- In PostgreSQL use `jsonb`, not `json`.
- Adding columns is no longer expensive.

## Follow-up questions

- **How is `jsonb` different from `json`?** `jsonb` is binary, indexable and drops duplicate keys; `json` stores the text verbatim.
- **Where do you validate JSON structure?** In the app (JSON Schema) or with `CHECK (jsonb_typeof(...))`.
- **How do you know a field should become a column?** When it starts appearing in the query log.
- **Trap:** "With `jsonb` you don't need normalization." JSON suits the sparse part; it doesn't replace the relational model.
