---
title: "How do you design a schema for multi-language content?"
level: mid
access: pro
order: 210
subtopic: schema-patterns
tier: extended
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
  wrong:
    - "JSON is compact and needs no JOIN, but per-translation constraints and per-locale indexes are harder than with a table."
    - "Copying every column duplicates price and stock, which then drift; each new language means a new table and code changes."
    - "Price and stock do not vary by language; copying them into each translation is exactly what causes inconsistency."
---

## Short answer

Two options: a **JSON column** holding translations, compact, no JOINs; or a **separate translation table** with full constraints and per-language indexes. Either way you need a **fallback** when a translation is missing.

```mermaid
flowchart TD
  P["product<br/>id, price"] --> T["product_translation<br/>PK product_id, locale"]
  R["Request locale = en"] --> T
  T -->|"no en row"| F["Fallback: vi"]
```

**3 points to say:**

1. Need to filter by language: a translation table.
2. Missing translation: use the default language.
3. Translate display fields only.

## 1. What does a translation table look like?

Like a bilingual menu: each dish and its price exist once; only the dish name has several versions.

```sql
CREATE TABLE product_translation (
  product_id BIGINT NOT NULL REFERENCES product(id),
  locale     VARCHAR(10) NOT NULL,      -- 'vi', 'en'
  name       TEXT NOT NULL,
  PRIMARY KEY (product_id, locale));

SELECT p.id, COALESCE(t.name, d.name) AS name    -- no 'en' → use 'vi'
FROM product p
LEFT JOIN product_translation t ON t.product_id = p.id AND t.locale = 'en'
JOIN      product_translation d ON d.product_id = p.id AND d.locale = 'vi';
```

## 2. JSON or a translation table?

| Criterion | JSON column | Translation table |
|---|---|---|
| JOIN | no | yes |
| Constraints per translation | hard | `NOT NULL`, FK |
| Index, search per language | hard | easy |

For display only, JSON is enough; to search by name in each language, use a translation table.

## 3. What else to watch?

- **Translate display fields only**: codes, prices, stock stay in the base table.
- Rarely-changing lookups (countries, currencies): keep them in the app's i18n files.
- Multilingual search: Elasticsearch, one field and analyzer per language.

## Follow-up questions

- **Where does the `en-US` → `en` → default fallback live?** One shared function in the app, or `COALESCE`.
- **Does adding a language change the schema?** No, with either option.
- **Trap:** adding columns `name_vi`, `name_en`...: every new language is a migration and the table grows with the language count.
