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

An inverted index stores each word with the list of documents containing it. `text` goes through an analyzer for full-text search; `keyword` keeps the string as is for exact filters.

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

## 1. How an inverted index maps words to documents

Save document 1 named "Máy Lạnh Mini" (mini air conditioner) and document 2 named "Quạt Mini" (mini fan). Elasticsearch splits the names into words, lowercases them and records `mini → [1, 2]`, `lạnh → [1]`, `quạt → [2]`. When someone types "Mini" it goes straight to the `mini` entry without reading each document.

Splitting and lowercasing are the analyzer's job. It runs at both write and search time, and both sides have to produce the same form of a word to match.

## 2. Exact filtering with `keyword` instead of `text`

The `status` field was mapped as `text`, so the value `PAID` is indexed as `paid`. A `term` query skips the analyzer, looks for exactly `PAID` and finds nothing. Mapping it as `keyword` fixes it.

| Type | Used for | Query |
|---|---|---|
| `text` | product names, descriptions | `match` |
| `keyword` | codes, emails, statuses | `term`, sort, aggregate |

If a field needs both, make `name` a `text` with a `name.raw` sub-field of type `keyword`.

## 3. Accent-free Vietnamese search with `asciifolding`

To find "máy lạnh" when someone types "may lanh", create a custom analyzer with `lowercase` and `asciifolding`; the second filter strips accents and turns `đ` into `d`. Without accents "bàn", "bán" and "bạn" all become `ban`, so keep an `accent` sub-field that still has them and boost it when searching:

```json
"name": { "type": "text", "analyzer": "vi_folding",
  "fields": { "accent": { "type": "text" }, "raw": { "type": "keyword" } } }
```

## Follow-up questions

- **Can you change the analyzer of a field with data?** No, you reindex into a new index.
- **How do you stop mappings from bloating?** Set `dynamic: strict`, and documents with unknown fields are rejected.
- **Trap:** Use Elasticsearch as the main database and you give up transactions and foreign keys. Keep the original in a relational DB, so a broken index can be rebuilt from it.
