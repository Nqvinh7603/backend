---
title: "What is an inverted index in Elasticsearch, and how do text and keyword differ?"
level: junior
access: free
order: 810
subtopic: elasticsearch
tags: [elasticsearch, full-text-search, analyzer]
posts: [elasticsearch-indexing-co-ban]
related: [elasticsearch-bool-filter-nested-refresh, elasticsearch-reindex-analyzer-shard-count]
---

## Short answer

An **inverted index** maps **each term to the list of documents containing it** (with positions and frequencies), like **the index at the back of a book**: finding a word is a term lookup, not a scan of every document. A **`text`** field goes through an analyzer and is split into tokens for **full-text search** (`match`). A **`keyword`** field keeps the whole string for **exact filtering** (`term`), sorting and aggregations.

## 1. What makes up an analyzer?

- **Character filters** (zero or more): fix the raw string, e.g. strip HTML.
- **Tokenizer** (exactly one): splits into tokens.
- **Token filters** (zero or more): lowercase, stop words, synonyms, stemming.

The analyzer runs **at both index and search time**; they must match, or queries find nothing.

## 2. How do you search Vietnamese without diacritics?

`lowercase` + `asciifolding` (which also maps `đ` → `d`). Folding makes different words collide ("bàn", "bán", "bạn"), so **keep an accented sub-field** and boost it so correctly accented matches rank higher.

```json
"name": {
  "type": "text",
  "analyzer": "vi_folding",
  "fields": {
    "accent": { "type": "text", "analyzer": "standard" },
    "raw":    { "type": "keyword" }
  }
}
```

## 3. When `text` and when `keyword`?

| Type | Used for | Queries |
|---|---|---|
| `text` | Product names, descriptions, content | `match` |
| `keyword` | Codes, emails, statuses, tags | `term`/`terms`, sort, `terms` aggregation |
| Multi-field | Both needed | `name` as `text`, `name.raw` as `keyword` |

Sorting and aggregations use **doc values** (column-wise storage per document), not the inverted index; `text` has no doc values, so it can't be sorted.

## Summary

- Inverted index: term → list of documents.
- `text`: analyzed, full-text search.
- `keyword`: whole string, exact filters, sort, aggregations.
- Same analyzer at index and search time.
- Vietnamese: folding + a boosted accented sub-field.

## Follow-up questions

- **What about a `term` query on a `text` field?** Usually no results, because the terms were lowercased and split.
- **How do you stop mapping bloat?** `dynamic: strict` on important indexes so unknown strings don't become `text` + `keyword` automatically.
- **Can you change the analyzer of a field with data?** Only by reindexing.
- **Trap:** "Elasticsearch is the primary database." It's a search index; the source of truth belongs in an RDBMS.
