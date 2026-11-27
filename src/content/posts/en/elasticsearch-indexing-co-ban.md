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

A homestay search page has to match without diacritics ("nha go da lat" finds "Nhà gỗ Đà Lạt"), filter by guests, amenities, price and a 5 km radius, and sort by distance or relevance within a few tens of milliseconds. This post looks at how Elasticsearch (ES) stores a document, then redesigns a homestay mapping (run on Elasticsearch 8.15.3, single node, Docker).

:::summary
- Inverted index for text search; columnar doc values for sorting and aggregations; BKD trees for ranges and geo.
- `text` goes through an analyzer for search; `keyword` stays whole for filters and sorting. Need both: a multi-field.
- Diacritic-free search: `lowercase` + `asciifolding`, plus an accented subfield boosted higher.
- Filtering several fields of one array element needs `nested`; `object` flattens and matches across elements.
- ES is a lagging copy of the DB via outbox/CDC; trap #1: treating it as the source of truth for availability or money.

**Picture it:** ES is a book's back-of-the-book index (inverted index) plus a columnar spreadsheet (doc values), both rebuilt from the original book, which is PostgreSQL.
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

## 1. When you need Elasticsearch

**Key idea:** start with PostgreSQL; add ES when you need relevance scoring, facets, language handling, or when search load starts hurting the transactional database.

| | PostgreSQL (`tsvector` + GIN, `pg_trgm`, PostGIS) | Elasticsearch |
| --- | --- | --- |
| Strong | No extra system, consistent, enough for a few million rows | Full-text, facets, geo, heavy reads via replicas |
| Weak | Relevance scoring, multi-language analyzers, search-as-you-type, large facets | A cluster to run, data **lags** by a few seconds |

::::deep[Push PostgreSQL as far as it goes before adding ES]
:::tradeoff[Search in PostgreSQL vs adding Elasticsearch]{level=mid}
- **PostgreSQL** covers part of this: `ILIKE` with `pg_trgm`, full-text search, PostGIS. Where text search in a relational database runs out of steam: [Hands-on EXPLAIN ANALYZE in PostgreSQL](/en/posts/explain-analyze-postgres-thuc-hanh) (the part on `LIKE` and `pg_trgm`).
- **PostgreSQL**: data stays consistent within one transaction, good enough for a few million rows with simple queries. Weak at: relevance scoring (BM25, per-field boosts), spelling correction, multi-dimensional aggregations for filters (facets) on large data.
- **Elasticsearch**: a sync pipeline you write yourself; operating cost includes heap, shards, upgrades; you must repair drift from the DB.
- My rule: start with PostgreSQL and move when you hit the weaknesses above. ES is never the source of truth for room availability or money.
:::

Before concluding that PostgreSQL "isn't enough", try its own full-text search properly: a generated `tsvector` column, a GIN index, and the write cost that comes with it (the pending list).
::::

## 2. Core concepts

**Key idea:** a shard holds many immutable segments; a document is searchable only after the next refresh (every second by default), so ES is near real-time.

| Concept | What it is |
| --- | --- |
| Index / document / mapping | ≈ table / row / schema |
| Shard | One Lucene index; primary count fixed at creation |
| Replica | A copy on another node: fault tolerance, reads |
| Segment | Immutable file, produced by each **refresh** |
| Translog | Write log, survives a node crash |

::::deep[Shards, segments, refresh and merging in detail]
- A **document** is one JSON object; the **mapping** is each field's type and how it's indexed.
- A primary shard is an independent Lucene index; a replica lives on another node.
- New documents go into an in-memory buffer; a **refresh** writes the buffer out as a new segment and opens it for search.
- The translog keeps data not yet flushed to disk.
- The one-second refresh only applies to indices that received a search in the last 30 seconds.
- Deleted or updated documents are only marked; small segments are **merged** in the background.
::::

:::pitfall[Calling `?refresh=true` after every write to "see it immediately" wrecks indexing performance]{level=mid}
Refreshing per document creates thousands of small segments and merging never stops. If you must read back a write, use `?refresh=wait_for`, or return the data from the DB or the response.
:::

## 3. Where a document goes

**Key idea:** inverted index for search, doc values for sorting and aggregations, BKD trees for ranges and geo, `_source` for the original JSON.

```mermaid
flowchart LR
  D["Document JSON"] --> T["text fields<br/>name, description"]
  D --> K["keyword, numeric, date fields<br/>type, amenities, price"]
  D --> G["geo_point field<br/>location"]
  D --> S["_source<br/>original JSON"]
  T --> A["Analyzer<br/>char filter → tokenizer → token filter"]
  A --> II["Inverted index<br/>term → document list"]
  K --> N["Normalizer (keyword, optional)"]
  N --> II
  K --> DV["Doc values<br/>columnar"]
  K --> BKD["BKD tree<br/>(numbers, dates)"]
  G --> BKD
  G --> DV
  S --> SF["Stored fields<br/>(.fdt/.fdx)"]
```

| Structure | Serves | On by default for |
| --- | --- | --- |
| Inverted index | `match`, `term`, `match_phrase` | text, keyword |
| BKD tree | `range` on numbers and dates, `geo_distance`, `geo_bounding_box` | numeric, date, ip, geo_point |
| Doc values | sort, aggregations, scripts | every type except text |
| `_source` | returning hits, reindexing | every document |

`text` has no doc values, so you can't sort or aggregate on it (section 6).

::::deep[Lucene files and how each structure stores data]
| Structure | Files | Stores |
| --- | --- | --- |
| Inverted index | `.tim`, `.tip`, `.doc`, `.pos` | term → documents, positions |
| BKD tree | `.kdd`, `.kdi`, `.kdm` | multi-dimensional points |
| Doc values | `.dvd`, `.dvm` | document → value, column-wise on disk |
| Stored fields `_source` | `.fdt`, `.fdx` | original JSON, compressed |

The inverted index is like the index at the back of a book: searching "đà lạt" looks up two terms and intersects two lists. It scans no documents, but can't answer "what's the price of document 42" (you'd walk every term); doc values answer that opposite question. Sorting by price, counting by type and averaging price all read doc values.
::::

## 4. Analyzers: turning text into terms

**Key idea:** an analyzer runs at both index and search time; `standard` keeps diacritics, so diacritic-free search needs `asciifolding`.

| Step | Count | Example |
| --- | --- | --- |
| 1. Character filter | zero or more | Strip HTML, replace `&` with `và` ("and") |
| 2. Tokenizer | exactly one | `standard` splits on Unicode word boundaries |
| 3. Token filter | zero or more | Lowercase, fold diacritics, synonyms |

```json
POST homestays_v1/_analyze
{ "analyzer": "standard", "text": "Nhà gỗ Đà Lạt, view đồi thông!" }
→ ["nhà", "gỗ", "đà", "lạt", "view", "đồi", "thông"]

POST homestays_v1/_analyze
{ "analyzer": "vi_folded", "text": "Nhà gỗ Đà Lạt, view đồi thông!" }
→ ["nha", "go", "da", "lat", "view", "doi", "thong"]
```

`vi_folded` = `standard` + `lowercase` + `asciifolding` (including `đ` → `d`).

:::pitfall[Folding away all diacritics makes different Vietnamese words collide]{level=mid}
"bàn" (table), "bán" (sell) and "bạn" (friend) all become `ban`; "Đà Lạt" collides with "da lát". Use a multi-field, accented (`standard`) and folded (`vi_folded`), with `multi_match` boosting the accented one.
:::

A **normalizer** is the `keyword` equivalent: no tokenizing, only `lowercase` and `asciifolding`.

::::deep[Search analyzer, compound words and multilingual content]
- The query "nha go da lat" on `vi_folded` returns h1 with score 2.647 and h2 ("Căn hộ trung tâm Đà Lạt", a city-centre apartment) with 0.918.
- Thanks to the normalizer, a `term` query on `city` matches whether the data says "Đà Lạt" or "da lat".
- The `standard` analyzer is just the `standard` tokenizer plus `lowercase`. The tokenizer also records token positions; token filters can also drop stop words and stem.
- The search string goes through the same analyzer (or a separate `search_analyzer` if declared); if the two sides differ, the terms never meet.
- The `standard` tokenizer splits by syllable and doesn't understand compound words ("Đà Lạt" is two tokens): use `match_phrase` or `shingle` when order matters. Vietnamese word-segmentation plugins are community plugins, not Elastic's, so weigh that before version upgrades.
- Translated content (a homestay name in Vietnamese and English): one subfield per language with its own analyzer. How the database stores them (a JSON column or a translation table, with fallback): [Data modeling case studies](/en/posts/data-modeling-case-study-da-ngon-ngu-sap-xep-lich).
::::

## 5. Designing the homestay mapping

**Key idea:** make the mapping `strict`, pick each type by how the field is used (search, filter, sort, return only), and use one shard for a small index.

Three common mistakes: `float_range` for an average price, an array of objects without `nested`, 2 shards for a small index.

::::deep[Rewritten homestay mapping (tested)]
The original gets a lot right: text with a keyword subfield, a normalizer for property type, `geo_point`, images with `index: false`, bulk-loading tips. My rewrite, which I ran:

```json
PUT homestays_v1
{
  "settings": {
    "number_of_shards": 1,
    "number_of_replicas": 1,
    "analysis": {
      "analyzer": {
        "vi_folded": { "type": "custom", "tokenizer": "standard", "filter": ["lowercase", "asciifolding"] }
      },
      "normalizer": {
        "lower": { "type": "custom", "filter": ["lowercase", "asciifolding"] }
      }
    }
  },
  "mappings": {
    "dynamic": "strict",
    "properties": {
      "homestay_id":   { "type": "keyword" },
      "name":          { "type": "text", "analyzer": "vi_folded",
                         "fields": { "raw": { "type": "keyword", "ignore_above": 256 } } },
      "description":   { "type": "text", "analyzer": "vi_folded" },
      "type":          { "type": "keyword", "normalizer": "lower" },
      "city":          { "type": "keyword", "normalizer": "lower" },
      "nightly_price": { "type": "long" },
      "price_range":   { "type": "long_range" },
      "max_guests":    { "type": "short" },
      "location":      { "type": "geo_point" },
      "amenities":     { "type": "keyword" },
      "host": { "properties": {
        "host_id":   { "type": "keyword" },
        "name":      { "type": "text" },
        "superhost": { "type": "boolean" } } },
      "rooms": { "type": "nested", "properties": {
        "bed":    { "type": "keyword" },
        "guests": { "type": "byte" } } },
      "images":     { "type": "keyword", "index": false, "doc_values": false },
      "rating":     { "type": "scaled_float", "scaling_factor": 100 },
      "created_at": { "type": "date" }
    }
  }
}
```

::::

| Field / setting | Choice | Why |
| --- | --- | --- |
| `dynamic` | `strict` | unknown fields rejected, ES doesn't guess types |
| `homestay_id` | `keyword` | `term` on `keyword` beats numbers |
| `name` | `text` + `name.raw` `keyword` | search on `name`, sort on `name.raw` |
| `nightly_price` | `long` | VND has no fractional part |
| `rating` | `scaled_float`, `scaling_factor: 100` | 4.87 is stored as 487 |
| `images` | `index: false`, `doc_values: false` | lives only in `_source` |
| `number_of_shards` | 1 | a few hundred thousand homestays is only a few GB |

::::deep[Each choice in detail: dynamic mapping, currency, images, shard size]
- **`strict`** rejects unknown fields with `strict_dynamic_mapping_exception`. Numbers are optimised for `range`, so exact-lookup ids are `keyword`.
- **Dynamic mapping** is handy for experiments but often guesses wrong (numeric strings become `long`, dates become `text`) and can spawn thousands of fields when data has dynamic keys.
- **Currencies with fractions**: use `scaled_float` or store the smallest unit as a `long`. `scaled_float` is stored as an integer after multiplying by `scaling_factor`, compresses better than `float` and has no binary rounding surprises in comparisons.
- **`images`**: queries on this field are rejected: "Cannot search on field [images] since it is not indexed nor has doc values".
- **Shards**: Elastic's docs recommend 10–50 GB per shard and under roughly 200 million documents. Many small shards make every query fan out to more shards and cost heap for metadata.
::::

### Range fields are for ranges, not single numbers

**Key idea:** a range field stores an interval (seasonal prices, opening hours, IP ranges); a single number like an average price must be numeric.

::::deep[Experiment: `price_range` (`long_range`) with three homestays]
Data: h1 700k–1.2M, h2 500k–650k, h3 3M–5M.

| Query on `price_range` | Result |
| --- | --- |
| `range` 550k–800k, `relation: intersects` (price range overlaps the budget) | h1, h2 |
| `range` 400k–1.3M, `relation: within` (price range fits entirely in the budget) | h1, h2 |
| `sort` by `price_range` | sort values are meaningless byte strings |
| `sort` by `nightly_price` | 600000, 850000, 3500000 |

The current docs say sorting on range fields is rejected with a 400.
::::

:::pitfall[Using `float_range` for a single value breaks sorting and aggregations]{level=mid}
On Elasticsearch 8.15, sorting on a range field returned internal byte strings, in the wrong order; aggregations are limited to `histogram` and `cardinality`. A single price belongs in `long` (VND) or `scaled_float`, a price range in its own range field.
:::

### Object vs nested

**Key idea:** Lucene has no nested objects, so `object` is flattened; an array of objects loses the link between fields of one element.

Rooms `[{bed: double, guests: 2}, {bed: single, guests: 1}]`, asking "a double for 1 guest?":

```json
// object: flattened into rooms_flat.bed = [double, single], rooms_flat.guests = [2, 1]
{ "query": { "bool": { "filter": [
  { "term": { "rooms_flat.bed": "double" } },
  { "term": { "rooms_flat.guests": 1 } } ] } } }
→ h1   (wrong: no room is a double for 1 guest)

// nested: each element is its own hidden document
{ "query": { "nested": { "path": "rooms", "query": { "bool": { "filter": [
  { "term": { "rooms.bed": "double" } },
  { "term": { "rooms.guests": 1 } } ] } } } } }
→ (no hits, correct)
```

:::pitfall[An array of objects mapped as `object` gives wrong results when you filter several fields of one element]{level=mid}
The conditions match across elements. Use `nested`, at the cost of a hidden document per element (100 rooms become 101 documents); a single object like `host` stays `object`.
:::

::::deep[Nested limits and choosing how to store child data]
The experiment stores the data as an object (`rooms_flat`) and as `nested` (`rooms`). Each nested element is a hidden Lucene document, so queries are slower. The defaults cap you at 10,000 nested objects per document and 100 nested fields per index.

:::tradeoff[Nested, denormalised flags, or a separate index for child data]{level=senior}
- **`nested`**: correct per element, child data travels with the parent. But updating one element reindexes the parent and all its hidden documents; a poor fit for child data that changes often or is large (reviews, daily prices).
- **Denormalised flat fields**: precompute what you filter on (`has_double_bed_for_two: true`, `max_room_guests: 2`). Fastest, but every new filter is a new field, recomputed when logic changes.
- **Separate index** (a `reviews` index with `homestay_id`): independent updates, no size limit; the cost is two queries or a `join` field (parent-child, slower still).
- For homestays: few rooms, rarely changed → `nested` or precomputed fields. Many reviews, added constantly → separate index, with the homestay keeping only `rating` and `review_count`.
:::
::::

## 6. Search queries

**Key idea:** only text that needs ranking goes in `must`; yes/no conditions (city, guests, amenities, radius) go in `filter`, which doesn't score and is cached.

```json
GET homestays/_search
{
  "query": {
    "bool": {
      "must": [
        { "match": { "name": { "query": "nhà gỗ" } } }
      ],
      "filter": [
        { "term":  { "city": "Đà Lạt" } },
        { "range": { "max_guests": { "gte": 2 } } },
        { "terms": { "amenities": ["wifi"] } },
        { "geo_distance": { "distance": "5km", "location": { "lat": 11.9416, "lon": 108.4383 } } }
      ]
    }
  },
  "sort": [
    { "_geo_distance": { "location": { "lat": 11.9416, "lon": 108.4383 }, "order": "asc", "unit": "m" } }
  ]
}
```

Result: h1, sort 2,180 m.

`must` scores with BM25, `filter` is cached per segment, `geo_distance` uses the BKD tree, facets read doc values.

:::pitfall[Sorting or aggregating on a `text` field is rejected]{level=junior}
"Fielddata is disabled on [name]... Please use a keyword field instead". `fielddata: true` builds columns **on the heap**, memory-hungry, sorting by token; sort on `name.raw` instead.
:::

::::deep[How each query part works, and deep pagination]
- `must` scores with BM25 (a relevance formula based on term frequency); `filter` only answers yes/no.
- `term` on `city` matches because the `lower` normalizer turns both "Đà Lạt" in the query and "da lat" in the data into `da lat`.
- Facets: a `terms` aggregation on `type` gives `apartment 1, cabin 1, villa 1`, and `avg` of `nightly_price` is 1,650,000.
- `geo_distance` uses the `geo_point` BKD tree and computes distance on a sphere, so it isn't distorted like distances measured in Web Mercator (SRID 3857) with PostGIS.

:::pitfall[`from` + `size` can't page deeper than 10,000 hits]{level=mid}
To serve `from=9990, size=10`, every shard sends its top 10,000 hits to the coordinating node, which merges them and throws away 9,990. That's why `index.max_result_window` defaults to 10,000 and deeper requests are rejected.

For "load more" or iterating over many hits, use `search_after` with a unique sort value (add `homestay_id` as a tie-breaker). Pair it with a point-in-time (PIT, a frozen view of the index) so results don't shift between pages. It's the same idea as keyset pagination in SQL.
:::
::::

### Daily availability doesn't belong in ES

**Key idea:** ES filters candidates and returns a few hundred ids; PostgreSQL checks daily availability for those ids and locks the room when booking.

The `homestay_availability` calendar (one row per night) changes with every booking, and each change means a reindex.

::::deep[Putting part of the calendar in ES]
A common approach joins `homestay_availability` to keep only homestays free every night; with `nested`, every calendar change reindexes the whole tree. You can put fully booked date spans in ES as `date_range` to prune, as long as the final check happens in the database.
::::

## 7. Syncing from PostgreSQL

**Key idea:** PostgreSQL is the source of truth; avoid dual writes, use an outbox or CDC, make ES writes safe against duplicates and reordering.

| Approach | Problem |
| --- | --- |
| Dual write | One side fails and they drift forever; ES may be written out of order |
| Outbox | A little more lag, needs a worker |
| CDC (change data capture) | Kafka and Debezium to operate |

Write idempotently with `homestay_id` as `_id`; add `?version=17&version_type=external` so a late, stale event can't overwrite newer data.

::::deep[How each sync path works, and external versioning]
- **Dual write**: the service writes the DB, then calls ES; the DB commits but ES fails (or vice versa), or two concurrent requests write out of order.
- **Outbox**: the same transaction writes the DB and an outbox row; a worker ships it to ES.
- **CDC**: Debezium reads PostgreSQL's WAL, publishes events to Kafka, a consumer writes ES.
- A fixed `_id`: writing it again yields the same document.
- The external version is the row's version from the DB; ES rejects any version less than or equal to the current one.
- I tried it: writing version 17 succeeded, then writing 16 or rewriting 17 both returned `version_conflict_engine_exception`. The consumer treats that as "a newer version is already there" and skips it, no retry.
::::

:::tradeoff[Changing a mapping: reindex into a new index behind an alias instead of editing in place]{level=mid}
Existing field types and the primary shard count can't change, so always read and write through an **alias** (`homestays` → `homestays_v1`).

| Step | Do |
| --- | --- |
| 1 | Create `homestays_v2` |
| 2 | Reindex (`_reindex` or reload from the DB), sync writes to both |
| 3 | Swap the alias atomically with `_aliases` |
| 4 | Drop `v1` once you're sure |
:::

::::deep[Changing field types, and the initial load of millions of documents with `_bulk`]
In-place changes are impossible for e.g. `object` to `nested`, or a different analyzer. Step 3 moves the alias to `v2`. Without an alias, renaming the index means changing code everywhere, with downtime.

For the first load (like a data-generation script), Elastic's docs recommend:

- Use `_bulk` with batches of a few MB to a few tens of MB, growing the size until throughput stops improving.
- Set `refresh_interval: -1` and `number_of_replicas: 0` during the load, then restore them.
- Let ES generate ids if you don't need fixed ones (it skips the duplicate-id check).
- On `429`, back off exponentially.
::::

## Exercises

### Exercise 1: A mapping for reviews

Task: add reviews. Each review has an author, 1–5 stars, Vietnamese text and a date. You need to search reviews by text, filter by stars, and show the average rating on the homestay search page. Design the mapping.

::::deep[Solution to Exercise 1: a separate `reviews_v1` index]
Use a separate `reviews_v1` index (alias `reviews`) rather than `nested` inside homestays, because reviews are numerous and keep arriving:

```json
PUT reviews_v1
{
  "settings": { "analysis": { "analyzer": {
    "vi_folded": { "type": "custom", "tokenizer": "standard", "filter": ["lowercase", "asciifolding"] } } } },
  "mappings": { "dynamic": "strict", "properties": {
    "review_id":   { "type": "keyword" },
    "homestay_id": { "type": "keyword" },
    "author_id":   { "type": "keyword" },
    "stars":       { "type": "byte" },
    "content":     { "type": "text", "analyzer": "standard",
                     "fields": { "folded": { "type": "text", "analyzer": "vi_folded" } } },
    "created_at":  { "type": "date" } } }
}
```

The average rating and review count are computed in PostgreSQL (or by a periodic aggregation) and written to the homestay document's `rating` and `review_count`, so the search page never queries the review index. `content` keeps diacritics for accurate ranking, and `content.folded` drops them for people typing without them. I ran it: `multi_match` "chu nha than thien" on `["content^2", "content.folded"]` found the review "Phòng sạch, chủ nhà thân thiện" ("Clean room, friendly host").
::::

### Exercise 2: explain why this homestay matched

Task: the query "homestay with a room for 4 guests with a double bed" returns a homestay that only has two rooms: `{bed: double, guests: 2}` and `{bed: bunk, guests: 4}`. Explain and fix it.

::::deep[Solution to Exercise 2: the object was flattened]
`rooms` is mapped as `object`, flattened into `rooms.bed = [double, bunk]` and `rooms.guests = [2, 4]`, so "bed = double" matches the first element and "guests = 4" matches the second.

Fix: change `rooms` to `nested` and use a `nested` query. Since you can't change a field type in place, create `homestays_v2` with the new mapping, reindex and switch the alias. If this is the only filter you need, precompute a `room_types` `keyword` field holding `"double:2", "bunk:4"` and filter with `term` on `"double:4"`.
::::

### Exercise 3: Review a mapping

Task: a mapping has `avg_price` as `float_range`, `host` as an object containing a `languages` array, 2 primary shards for 200,000 documents, and `title` as `text` with `fields.keyword`. Point out the problems.

::::deep[Solution to Exercise 3: four points in the mapping]
- `avg_price` is a single number, so it should be `scaled_float` or a `long` in the smallest unit; otherwise you can't sort or aggregate on it.
- `host` is a single object, so `object` is enough. `languages` is an array of plain values (`keyword`), not of objects, so it doesn't need `nested` either; `nested` is only for arrays of objects when you query several fields of the same element.
- 200,000 documents is a few GB: 1 primary shard (plus replicas) fits the 10–50 GB per shard guideline.
- `title` with a `keyword` subfield is right: search on `title`, sort and aggregate on `title.keyword`.
::::

## Remember

- [ ] Which queries each structure (inverted index, doc values, BKD tree, `_source`) serves.
- [ ] Why `text` can't be sorted, fixed with a multi-field.
- [ ] Diacritic-free search that still ranks accented matches first.
- [ ] When `nested` is required instead of `object`, and what it costs.
- [ ] A PostgreSQL → ES sync safe against duplicate and out-of-order events.
- [ ] Changing a mapping in production without downtime.

Further reading for the AI era: [Hybrid search: full-text, vectors and reranking](/en/posts/tim-kiem-lai-full-text-vector-rerank), combining BM25 with vectors through RRF, in PostgreSQL or with the `rrf` retriever.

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
