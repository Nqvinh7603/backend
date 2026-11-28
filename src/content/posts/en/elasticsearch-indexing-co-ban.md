---
title: "Elasticsearch: analyzers, the inverted index, doc values and a mapping for homestay search"
description: "How Elasticsearch stores a document (analyzers, inverted index, _source, doc values, BKD trees), and a homestay search mapping tested on Elasticsearch 8.15: Vietnamese diacritic folding, object vs nested, a misused range field, shard sizing and syncing from PostgreSQL."
date: 2026-11-18
area: database
level: mid
kind: concept
series: backend-advanced
tags: [elasticsearch, inverted-index, analyzer, doc-values, nested-mapping, full-text-search]
---

:::summary
```mermaid
flowchart LR
  D["JSON document"] --> T["text field"] --> A["Analyzer"] --> II["Inverted index: search"]
  D --> K["keyword, number, date"] --> DV["Doc values: sort, aggregate"]
  K --> BKD["BKD tree: range, geo"]
  D --> S["_source: return original JSON"]
```

- **Inverted index** for text search; **doc values** (columnar) for sorting and aggregations; **BKD tree** for ranges and geo.
- `text` goes through an analyzer for search; `keyword` stays as-is for filtering and sorting. Need both: use a multi-field.
- Accent-insensitive search: `lowercase` + `asciifolding`, plus an accented subfield boosted higher.
- Filtering several fields on the same array element needs `nested`; `object` is flattened and matches across elements.
- ES is a lagging copy of the DB via outbox or CDC; never the source of truth for availability or money.

**Read on if:** you need "nha go da lat" to find "Nhà gỗ Đà Lạt" and filter by price, guests and a 5 km radius.
:::

::::sheet
### When you need Elasticsearch
Start with PostgreSQL. Add ES when you need **relevance scoring**, facets, language processing, or when search load starts hurting the transactional DB.

- PostgreSQL: `tsvector` + GIN, `pg_trgm`, PostGIS; fine for millions of rows
- ES: full-text, facets, geo, heavy reads via replicas
- ES is never the source of truth for money or availability

### Where a document is stored
Each field goes into the structure that suits its queries. A `text` field has no **doc values**, so it can't be sorted or aggregated.

| Structure | Serves |
| --- | --- |
| Inverted index (term → documents) | `match`, `term` |
| Doc values (columnar) | Sort, aggregations |
| BKD tree | Number, date, geo ranges |
| `_source` | Returning the JSON, reindexing |

### Analyzers and accent-free search
An analyzer is character filter → tokenizer → token filter, applied at index and search time. `standard` keeps diacritics, so add **`asciifolding`**.

```mermaid
flowchart TD
  A["Nhà gỗ Đà Lạt"] --> B["standard tokenizer"]
  B --> C["lowercase"]
  C --> D["asciifolding"]
  D --> E["nha, go, da, lat"]
```

### Mapping and queries
Use a `strict` mapping and pick types by how a field is used. Ranked text goes in **`must`**, yes/no conditions in **`filter`** (no scoring, cached).

| Need | Field type |
| --- | --- |
| Search and sort by name | `text` + `name.raw` `keyword` |
| Filter several fields on one element | `nested` |
| A single price | `long`, not `float_range` |
| Images only returned | `index: false` |

### Syncing from PostgreSQL
PostgreSQL is the source of truth, ES a copy. Avoid dual writes; use an **outbox or CDC**, with idempotent, versioned writes.

- `_id` = primary key: replays give the same document
- `version_type=external`: late old events are rejected
- Mapping change: new index, reindex, atomic alias swap
- Final availability check happens in the database

### Remember
- `keyword` for filtering and sorting; `text` for search.
- ES is near real-time: searchable after the next refresh.
- Keep an accented sub-field boosted above the folded one.
- Always read and write through an alias.
### Interview points
- `text` vs `keyword`? → text is analyzed for search, keyword kept for filtering.
- When to use `nested`? → Filtering several fields on the same array element.
- Safe DB-to-ES sync? → Outbox/CDC, `_id` = PK, external version.
### Common mistakes
- `?refresh=true` after every write: thousands of segments, slow writes.
- Object arrays as `object`: filters match across different elements.
- Folding all diacritics: "bàn", "bán", "bạn" become identical.
::::

## 1. The problem

A homestay search page must ignore Vietnamese accents, filter by guests, amenities, price and a 5 km radius, and sort by distance, all within tens of ms. The first mapping used `float_range` for the average price and an `object` array for rooms: price sorting came out in the wrong order, and "double bed for 1 guest" returned matches that don't exist.

## 2. Key idea

Start with PostgreSQL (`tsvector` + GIN, `pg_trgm`, PostGIS). Add **Elasticsearch** (ES) when you need relevance scoring, large facets, language processing, or when search load starts hurting the transactional DB. A new document becomes searchable only after the next **refresh** (every second by default): ES is near real-time.

| Structure | Serves | Default for |
| --- | --- | --- |
| Inverted index | `match`, `term`, `match_phrase` | text, keyword |
| BKD tree | numeric and date `range`, `geo_distance` | numbers, date, geo_point |
| Doc values | sorting, aggregations | every type except text |
| `_source` | returning hits, reindexing | every document |

`text` has no doc values, so it can't be sorted. Sort on `name.raw` (a `keyword`); don't turn on `fielddata: true`.

### 2.1 What does an analyzer do?

An **analyzer** is character filters → tokenizer → token filters, run both at index time and at search time. The `standard` analyzer keeps accents: "Nhà gỗ Đà Lạt" becomes `nhà, gỗ, đà, lạt`. Add `asciifolding` and it becomes `nha, go, da, lat` (including `đ` → `d`).

Stripping all accents makes "bàn", "bán" and "bạn" collide. So keep two subfields, one accented and one folded, and boost the accented one.

### 2.2 How do you pick a field type?

| Type | Use when | Don't use when |
| --- | --- | --- |
| `text` + `keyword` subfield | names you search and sort | ids and codes: `keyword` alone |
| `long` / `scaled_float` | a single number: price, rating | a seasonal price range |
| `long_range` | a range: seasonal price, time window | an average price: sorting breaks |
| `nested` | object arrays filtered on several fields per element | a single object like `host`; children that change constantly |
| Separate index | many children added all the time (reviews) | a few rarely changing elements |

Also: `dynamic: "strict"` so ES doesn't guess types; an index of a few GB needs **1 primary shard** (Elastic suggests 10–50 GB per shard).

## 3. In code

Only text that needs ranking goes in `must`; yes/no conditions go in `filter`, which is unscored and cached.

```json
GET homestays/_search
{
  "query": { "bool": {
    "must":   [ { "match": { "name": "nhà gỗ" } } ],
    "filter": [
      { "term":  { "city": "Đà Lạt" } },
      { "range": { "max_guests": { "gte": 2 } } },
      { "terms": { "amenities": ["wifi"] } },
      { "geo_distance": { "distance": "5km", "location": { "lat": 11.94, "lon": 108.44 } } }
    ] } },
  "sort": [ { "_geo_distance": { "location": { "lat": 11.94, "lon": 108.44 }, "unit": "m" } } ]
}
// -> h1, sort = 2180 (m)
```

The Java client and Spring Data Elasticsearch build exactly this query tree; read the JSON they send when debugging.

::::deep[Syncing from PostgreSQL and changing a mapping without downtime]
PostgreSQL is the source of truth. Avoid **dual writes** (the DB commits, ES fails, and they drift forever). Use an **outbox** (write an event row in the same transaction; a worker sends it to ES) or **CDC** (Debezium reads the WAL through Kafka).

- Idempotent writes: use `homestay_id` as `_id`.
- Stop late old events: `?version=17&version_type=external`; ES rejects a version less than or equal to the current one with `version_conflict_engine_exception`, and the consumer skips it instead of retrying.
- Field types and the primary shard count can't change in place. Always read and write through an **alias** `homestays` → `homestays_v1`; to change the mapping, create `v2`, reindex, and swap the alias atomically with `_aliases`.
- Per-night availability changes with every booking: keep it in PostgreSQL. ES narrows to a few hundred ids; the DB checks the calendar and locks the room when booking.
::::

## 4. Working with AI

**Hand to AI:** writing mappings and queries from a description, `_bulk` loading scripts, tests comparing results against sample data.

**Check in AI-written code:**

- [ ] The mapping has `dynamic: "strict"`; fields used for sorting or aggregations are not `text`.
- [ ] A single number uses a numeric type, not a range field.
- [ ] Object arrays filtered on several conditions are `nested`, and the query uses `nested`.
- [ ] Yes/no conditions sit in `filter`, not `must`.
- [ ] No `?refresh=true` after every write; code reads and writes through an alias.

## 5. Exercises

### Exercise 1: Read a wrong result

The query "room for 4 guests with a double bed" returns a homestay with only `{bed: double, guests: 2}` and `{bed: bunk, guests: 4}`. Explain and fix it.

::::deep[Solution to Exercise 1]
`rooms` is an `object`, flattened into `rooms.bed = [double, bunk]` and `rooms.guests = [2, 4]`, so "double" matches the first element and "4" matches the second.

Fix: change `rooms` to `nested` and use a `nested` query. The type can't change in place, so create `homestays_v2`, reindex and swap the alias. If you only need this one filter, precompute a `keyword` field `room_types: ["double:2", "bunk:4"]` and filter with `term` `"double:4"`.
::::

### Exercise 2: Pick where reviews live

The AI suggests putting reviews inside the homestay document as `nested`. Reviews have Vietnamese text, stars and a date; the search page needs the average rating. Choose and explain.

::::deep[Solution to Exercise 2]
Not `nested`: reviews are many and keep arriving, and each new one reindexes the whole homestay with all its hidden documents. Use a **separate index** `reviews_v1` with `homestay_id`, `stars` (`byte`), `content` (accented `text` plus a folded subfield) and `created_at`.

Compute the average and count in PostgreSQL and write them to the homestay's `rating` and `review_count`, so the search page never queries the review index. The choice changes if each homestay has only a few fixed reviews.
::::

## Summary

- Inverted index to search, doc values to sort and aggregate, BKD tree for ranges and geo.
- `text` to search, `keyword` to filter and sort; need both, use a multi-field.
- Accent-insensitive search with `asciifolding`, plus an accented field to boost.
- Object arrays filtered per element must be `nested`.
- ES is a lagging copy via outbox or CDC; change mappings through an alias.

Read more: [Hybrid search: full-text, vectors and rerank](/en/posts/tim-kiem-lai-full-text-vector-rerank).

## Useful phrases for interviews

- "Full-text queries go to the inverted index; sorting and aggregations read doc values."
- "We use a custom analyzer with ASCII folding so users can search without diacritics."
- "Anything that doesn't affect relevance goes into the filter clause, which is cached and doesn't score."
- "Arrays of objects are flattened unless you map them as nested."
- "The application only talks to an alias, so we can reindex and swap without downtime."
- "PostgreSQL stays the source of truth; Elasticsearch is a search projection that lags by a few seconds."
- "We sync through the outbox and use external versioning so late events can't overwrite newer data."
- "For deep pagination we use search_after with a point-in-time instead of from and size."

## References

- [Elasticsearch: Anatomy of an analyzer](https://www.elastic.co/docs/manage-data/data-store/text-analysis/anatomy-of-an-analyzer)
- [Elasticsearch: Near real-time search](https://www.elastic.co/docs/manage-data/data-store/near-real-time-search)
- [Elasticsearch: Nested field type](https://www.elastic.co/docs/reference/elasticsearch/mapping-reference/nested)
- [Elasticsearch: Range field types](https://www.elastic.co/docs/reference/elasticsearch/mapping-reference/range)
- [Elasticsearch: doc_values](https://www.elastic.co/docs/reference/elasticsearch/mapping-reference/doc-values)
- [Elasticsearch: Numeric field types](https://www.elastic.co/docs/reference/elasticsearch/mapping-reference/number)
- [Elasticsearch: Size your shards](https://www.elastic.co/docs/deploy-manage/production-guidance/optimize-performance/size-shards)
- [Elasticsearch: Tune for indexing speed](https://www.elastic.co/docs/deploy-manage/production-guidance/optimize-performance/indexing-speed)
