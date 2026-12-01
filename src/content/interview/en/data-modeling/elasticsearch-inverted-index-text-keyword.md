---
title: "What is an inverted index in Elasticsearch, and how do text and keyword differ?"
level: junior
access: free
order: 810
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
---

## Short answer

An **inverted index** maps **each term to the list of documents** containing it, like a book's index. **`text`** goes through an analyzer for **full-text search**; **`keyword`** keeps the string as-is for **exact filtering**, sorting and aggregations.

```mermaid
flowchart TD
  S["Máy Lạnh Mini"] -->|"text: analyzer"| T["máy · lạnh · mini"]
  T --> M["match: full-text"]
  S -->|"keyword: as-is"| K["Máy Lạnh Mini"]
  K --> F["term, sort, aggregate"]
```

**3 points to say:**

1. **Inverted index**: term → list of documents; finding a word is a term lookup, not a scan of every document.
2. **`text`** is analyzed for `match`; **`keyword`** is the raw string for `term`, sort, aggregate; the analyzer must be **the same at index and search time**.
3. Vietnamese: **folding** strips accents + an **accented sub-field** that gets boosted.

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

## Follow-up questions

- **What about a `term` query on a `text` field?** Usually no results, because the terms were lowercased and split.
- **How do you stop mapping bloat?** `dynamic: strict` on important indexes so unknown strings don't become `text` + `keyword` automatically.
- **Can you change the analyzer of a field with data?** Only by reindexing.
- **Trap:** "Elasticsearch is the primary database." It's a search index; the source of truth belongs in an RDBMS.
