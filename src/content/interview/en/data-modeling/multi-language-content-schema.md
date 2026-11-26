---
title: "How do you design a schema for multi-language content?"
level: junior
access: free
order: 1050
tags: [data-modeling, i18n]
posts: [data-modeling-case-study-da-ngon-ngu-sap-xep-lich]
related: [json-column-vs-relational-columns, data-modeling-process-new-feature]
---

## Short answer

Two common options: a JSON column holding translations in the same table (`name = {"vi": "...", "en": "..."}`), or a separate translation table `(entity_id, locale, fields..)`. JSON is simple, needs no JOIN, and adding a language needs no schema change; a translation table gives full constraints, indexes and per-language search. Either way you need a fallback language when a translation is missing.

## Deep dive

### Translation table

```sql
CREATE TABLE product_translation (
  product_id  BIGINT      NOT NULL REFERENCES product(id),
  locale      VARCHAR(10) NOT NULL,          -- 'vi', 'en', 'en-US'
  name        TEXT        NOT NULL,
  description TEXT,
  PRIMARY KEY (product_id, locale)
);

SELECT p.id, COALESCE(t.name, d.name) AS name
FROM product p
LEFT JOIN product_translation t ON t.product_id = p.id AND t.locale = 'en'
JOIN      product_translation d ON d.product_id = p.id AND d.locale = 'vi';
```

Pros: `NOT NULL`, length checks and FKs per translation; indexes/full-text per locale; you can see which products lack a translation. Cons: an extra JOIN (two with fallback).

### JSON column

`name jsonb` with `name->>'en'` or `COALESCE(name->>'en', name->>'vi')`. Good when few fields need translating, the record is read as a whole and you do not search per language. It is hard to enforce "a `vi` version must exist" (needs `CHECK (name ? 'vi')`) and hard to do per-locale full-text search.

### Practical notes

- Only translate display fields; codes, prices and statuses stay in the base table.
- Rarely changing catalogs (countries, currencies) can keep translations in the application's i18n files instead of the DB.
- Multi-language search is usually pushed to Elasticsearch with one field/analyzer per language.

## Tips & follow-ups

- Follow-up: "Where does the `en-US` → `en` → default fallback chain live?" — in the application or in `COALESCE`, ideally one shared function.
- Senior point: choose by query — filter/search per language means a translation table; display only means JSON.
- Cache by `(entity, locale)`, since translated content rarely changes.
- **Common misconception:** adding `name_vi`, `name_en`… columns — every new language becomes a migration and the table grows with the language count.
