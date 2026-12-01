---
title: "How do you design a schema for multi-language content?"
level: mid
access: free
order: 210
subtopic: schema-patterns
tags: [data-modeling, i18n]
posts: [data-modeling-case-study-da-ngon-ngu-sap-xep-lich]
related: [json-column-vs-relational-columns, data-modeling-process-new-feature]
quiz:
  question: "You need constraints on translations and per-language name search with its own index. Which design fits better?"
  options:
    - "A separate translation table, primary key `(product_id, locale)`, indexed per language"
    - "A JSON column `{vi, en}`, since it makes constraints and locale search easiest"
    - "One table per language, `products_vi`, `products_en`, copying every column"
    - "Translate every column, including price and stock, for consistency"
  answer: 0
  why: "A translation table gives full constraints and per-language indexes. JSON is compact but hard to constrain and search by locale; translate only display fields, never price or quantity."
---

## Short answer

Two approaches: a **JSON column** holding translations (`{"vi": "...", "en": "..."}`), compact with no JOIN; or a **separate translation table** with full **constraints, indexes and per-language search**. Either way you need a **fallback** for missing translations.

```mermaid
flowchart TD
  P["product<br/>id, price"] --> T["product_translation<br/>PK product_id, locale"]
  R["Request locale = en"] --> T
  T -->|"no en row"| F["Fallback: vi"]
```

**3 points to say:**

1. **JSON**: compact, no JOIN, new languages need no schema change; but **hard to constrain and search per locale**.
2. **Translation table**: PK **`(entity_id, locale)`**, full constraints and per-language indexes.
3. Always have a **fallback** for missing translations; **only translate display fields**.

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

## Follow-up questions

- **Where does the `en-US` → `en` → default fallback live?** In the app or via `COALESCE`; keep one shared function.
- **Do small catalogs need a translation table?** Usually not; i18n files are enough.
- **Trap:** Adding `name_vi`, `name_en`... columns: every new language is a migration and the table grows with the language count.
