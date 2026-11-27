---
title: "When should an attribute go into a JSON column, and when into real columns or tables?"
level: senior
access: pro
order: 1190
tags: [json, jsonb, schema, gin-index]
posts: [json-ddl-online-kieu-du-lieu-va-view, data-modeling-case-study-da-ngon-ngu-sap-xep-lich]
related: [sql-data-types-money-int-varchar, multi-language-content-schema, online-ddl-schema-migration-production]
---

## Short answer

JSON suits sparse attributes that vary by record type, are read with the whole record and are only displayed. Once a field appears in `WHERE`, JOINs, `ORDER BY`, needs constraints, is updated on its own, or is present on most rows, promote it to a real column or table. In between, a generated column or an expression/GIN index covers a few occasionally filtered fields.

## Deep dive

### The upgrade path

```sql
-- occasional filter: expression index
CREATE INDEX ON product ((attrs->>'brand'));
-- or GIN for containment queries
CREATE INDEX ON product USING gin (attrs jsonb_path_ops);
SELECT * FROM product WHERE attrs @> '{"color":"red"}';
-- primary filter: generated column (MySQL 8 has them too)
-- PostgreSQL 18 defaults to VIRTUAL, which can't be indexed: say STORED
ALTER TABLE product ADD COLUMN brand text
  GENERATED ALWAYS AS (attrs->>'brand') STORED;
```

### The cost of JSON

- No types, `NOT NULL` or FKs per field; misspelled keys go unnoticed.
- The planner has no statistics inside JSON, so row estimates are poor.
- Updating one field rewrites the whole value (and the whole row under PostgreSQL MVCC); large documents get TOASTed.
- GIN indexes noticeably slow down writes.

### Tag array + GIN vs an N–N table

`tags text[]` with GIN reads fast without JOINs; but there is no FK, renaming a tag rewrites every row containing it (measured ~300 ms vs 2 ms with an N–N table), writes are slower and you are tied to PostgreSQL. It fits when tags are nearly immutable and reads dominate.

### An outdated reason

"Use JSON to avoid ALTER TABLE" no longer holds: adding a nullable column or one with a constant default is a metadata operation (`ALGORITHM=INSTANT` in MySQL 8, PostgreSQL 11+), practically instant.

## Tips & follow-ups

- Use `jsonb` (binary, indexable, deduplicated keys) rather than `json` (verbatim text) in PostgreSQL.
- Validate structure in the application (JSON Schema) or with `CHECK (jsonb_typeof(...))`.
- Senior point: watch which JSON fields show up in the query log — that is the signal to promote them to columns.
- **Common misconception:** PostgreSQL has `jsonb`, so you need neither MongoDB nor normalization — JSON fits the sparse parts and does not replace the relational model.
