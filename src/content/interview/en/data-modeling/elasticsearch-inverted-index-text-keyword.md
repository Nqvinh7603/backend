---
title: "What is an inverted index in Elasticsearch, and how do text and keyword differ?"
level: junior
access: free
order: 1040
tags: [elasticsearch, full-text-search, analyzer]
posts: [elasticsearch-indexing-co-ban]
related: [elasticsearch-bool-filter-nested-refresh, elasticsearch-reindex-analyzer-shard-count]
---

## Short answer

An inverted index maps each term to the list of documents containing it (with positions and frequencies), like the index at the back of a book, so finding a word is a term lookup instead of scanning every document. A `text` field goes through an analyzer and is split into tokens for full-text search with `match`; a `keyword` field keeps the whole string for exact filtering (`term`), sorting and aggregations.

## Deep dive

### Analyzer

It consists of 0+ character filters (fix the raw string, e.g. strip HTML), exactly 1 tokenizer (split into tokens) and 0+ token filters (lowercase, stop words, synonyms, stemming). The analyzer runs at index time and at search time; the two must match or queries find nothing.

Accent-insensitive Vietnamese search: `lowercase` + `asciifolding` (which also maps `đ` → `d`). Because stripping accents merges different words ("bàn", "bán", "bạn"), keep an accented sub-field and boost it so correctly accented matches rank higher.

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

### When to use which

- `text`: product names, descriptions, content searched by words.
- `keyword`: codes, emails, statuses, tags, values used in `term`/`terms`, sorting, `terms` aggregations.
- Fields needing both: a multi-field as above (`name` as `text`, `name.raw` as `keyword`).

Sorting/aggregations use doc values (columnar per-document storage), not the inverted index; `text` has no doc values and cannot be sorted.

## Tips & follow-ups

- Follow-up: "What happens with a `term` query on a `text` field?" — usually no hits, since the stored terms were lowercased/split.
- Senior point: disable dynamic mapping on important indices (`dynamic: strict`) so unexpected strings do not become `text` + `keyword` and bloat the mapping.
- Changing the analyzer of a field that already has data requires a reindex.
- **Common misconception:** Elasticsearch is the primary database — it is a search index; the source of truth should stay in the RDBMS.
