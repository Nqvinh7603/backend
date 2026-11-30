---
title: "How do you design a schema for multi-language content?"
level: junior
access: free
order: 310
subtopic: schema-patterns
tags: [data-modeling, i18n]
posts: [data-modeling-case-study-da-ngon-ngu-sap-xep-lich]
related: [json-column-vs-relational-columns, data-modeling-process-new-feature]
---

## Short answer

Two common approaches: **a JSON column** holding translations inside the table (`name = {"vi": "...", "en": "..."}`), or **a separate translation table** `(entity_id, locale, field...)`. JSON is simple, needs no JOIN, and adding a language doesn't change the schema. A translation table gives proper **constraints, indexes and per-language search**. Either way you need a **fallback language** for missing translations.

## 1. What does a translation table look like?

```sql
CREATE TABLE product_translation (
  product_id  BIGINT      NOT NULL REFERENCES product(id),
  locale      VARCHAR(10) NOT NULL,          -- 'vi', 'en', 'en-US'
  name        TEXT        NOT NULL,
  description TEXT,
  PRIMARY KEY (product_id, locale)
);

SELECT p.id, COALESCE(t.name, d.name) AS name      -- no 'en', fall back to 'vi'
FROM product p
LEFT JOIN product_translation t ON t.product_id = p.id AND t.locale = 'en'
JOIN      product_translation d ON d.product_id = p.id AND d.locale = 'vi';
```

## 2. What does the JSON column look like?

```sql
SELECT COALESCE(name->>'en', name->>'vi') FROM product;
ALTER TABLE product ADD CHECK (name ? 'vi');   -- a 'vi' version is required
```

## 3. Which one do you pick?

| Aspect | JSON column | Translation table |
|---|---|---|
| JOIN | No | Yes (twice with fallback) |
| Adding a language | No schema change | No schema change |
| Per-translation constraints | Hard | `NOT NULL`, length, FK |
| Index/full-text per locale | Hard | Easy |
| Finding missing translations | Hard | One query |

**Decide by queries**: filtering/searching by language means a translation table; display only means JSON.

## 4. What else to keep in mind?

- **Translate only display fields**; codes, prices, statuses stay in the base table.
- **Rarely changing catalogs** (countries, currencies): keep translations in the app's i18n files.
- **Multilingual search**: Elasticsearch with one field/analyzer per language.
- **Cache by `(entity, locale)`**, since translated content rarely changes.

## Summary

- JSON: compact, no JOIN, hard to constrain and search per locale.
- Translation table: PK `(entity_id, locale)`, full constraints and indexes.
- Always have a fallback for missing translations.
- Translate only display fields.

## Follow-up questions

- **Where does the `en-US` → `en` → default fallback live?** In the app or via `COALESCE`; keep one shared function.
- **Do small catalogs need a translation table?** Usually not; i18n files are enough.
- **Trap:** Adding `name_vi`, `name_en`... columns: every new language is a migration and the table grows with the language count.
