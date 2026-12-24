---
title: "What is an inverted index in Elasticsearch, and how do text and keyword differ?"
level: junior
access: pro
order: 910
subtopic: elasticsearch
tags: [elasticsearch, full-text-search, analyzer]
posts: [elasticsearch-indexing-co-ban]
related: [elasticsearch-bool-filter-nested-refresh, elasticsearch-reindex-analyzer-shard-count]
quiz:
  question: "Field `status` holds values like `PAID` and needs exact `term` filtering and aggregations. How should it be mapped?"
  options:
    - "`keyword`: keeps the string as is, for `term`, sort and aggregations"
    - "`text`, because the analyzer makes matching more exact"
    - "`text`, because only `text` goes into the inverted index"
    - "Either one; `term` on `text` gives the same result"
  answer: 0
  why: "`keyword` stores the exact string, so `term` matches and aggregations work. `text` is analyzed (e.g. into `paid`), so a `term` for `PAID` may find nothing."
  wrong:
    - "The analyzer splits and lowercases text, which suits full-text search. Exact matching needs the string kept as is."
    - "`keyword` goes into the inverted index too, as one whole term instead of being split into words."
    - "`text` stores analyzed terms such as `paid`, so `term` with `PAID` finds nothing; aggregating on `text` is also off by default."
---

## Short answer

An **inverted index** maps **each word to the list of documents** containing it, like the index at the back of a book. **`text`** goes through an analyzer for full-text search; **`keyword`** keeps the string as-is for exact filters, sorting and aggregations.

```mermaid
flowchart TD
  S["Máy Lạnh Mini"] -->|"text: analyzer"| T["máy · lạnh · mini"]
  T --> M["match: full-text"]
  S -->|"keyword: as-is"| K["Máy Lạnh Mini"]
  K --> F["term, sort, aggregate"]
```

**3 points to say:**

1. Look up words, don't scan documents.
2. `text` to search, `keyword` to filter.
3. Vietnamese: accent-free plus an accented copy.

## 1. What is an inverted index?

Like a book's back index: look up "transaction" and see pages 12, 40, 87 at once, no flipping through the whole book. The analyzer splits strings into words, lowercases and, if configured, strips accents or HTML; it runs **at both write and search time**, and both sides must match.

## 2. When `text`, when `keyword`?

| Type | Used for | Query |
|---|---|---|
| `text` | product names, descriptions | `match` |
| `keyword` | codes, emails, statuses | `term`, sort, aggregate |
| both | need search and filtering | `name` is `text`, `name.raw` is `keyword` |

A status `PAID` mapped as `text` becomes `paid`, so a `term` query for `PAID` finds nothing.

## 3. How do you search Vietnamese without accents?

Use `lowercase` + `asciifolding` (strip accents, `đ` to `d`). Stripping accents merges many words ("bàn", "bán", "bạn"), so keep an **accented sub-field** and boost it:

```json
"name": { "type": "text", "analyzer": "vi_folding",
  "fields": { "accent": { "type": "text" }, "raw": { "type": "keyword" } } }
```

## Follow-up questions

- **Can you change the analyzer of a field with data?** No, you reindex into a new index.
- **How do you stop mappings from bloating?** `dynamic: strict` so unknown strings don't become new fields.
- **Trap:** "Elasticsearch is the primary database." It's a search index; the source of truth belongs in a relational DB.
