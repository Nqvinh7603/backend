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

Put translations in their own table, with primary key `(product_id, locale)`, when you need to search or enforce constraints per language. If you only display the text, one JSON column is enough.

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

## 1. Translation table: one row per language

Product 42 has a Vietnamese name and nobody has translated it yet, but the English page still has to show something. The SELECT below looks for the `en` row first and uses the `vi` row when there is none.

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

The last `JOIN` is an inner join, so a product with no `vi` row disappears from the result. Save the `vi` row in the same transaction that creates the product.

## 2. A JSON column is compact but harder to search

With `{"vi": "...", "en": "..."}` in the `name` column, one row holds everything and no JOIN is needed. In return, it is hard to require a name in every translation, and fast search needs a separate index for each language.

The translation table gives you `NOT NULL`, foreign keys, and one `(locale, name)` index that serves every language. If the screen has a search-by-name box, choose the table.

## 3. Price and stock stay in the base table

Price doesn't depend on language. Copy it into each translation and sooner or later two copies disagree. Lookups that rarely change, such as countries and currencies, can live in the app's i18n files.

For full-text search, send the data to Elasticsearch with one field and one analyzer per language.

## Follow-up questions

- **Where does the `en-US` → `en` → default fallback live?** One shared function in the app, or `COALESCE`.
- **Does adding a language change the tables?** No, with either option.
- **Trap:** Columns named `name_vi` and `name_en` are quick to add at first, but every new language then needs a migration and an edit to every query.
