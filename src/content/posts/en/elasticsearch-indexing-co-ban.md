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

A homestay search page needs a lot: typing "nha go da lat" without diacritics should still find "Nhà gỗ Đà Lạt"; users filter by guests, amenities and price within 5 km of a point; results are sorted by distance or relevance and come back in a few tens of milliseconds. PostgreSQL can do part of this (`ILIKE` with `pg_trgm`, full-text search, PostGIS), but as data and query types grow, a search engine like **Elasticsearch** (ES) is the better tool for the job.

This post starts from the course project's "how ES stores a document" diagram, explains each on-disk structure and which queries it serves, then redesigns the homestay mapping and fixes a few things that weren't right in the original. I ran every mapping and query here on Elasticsearch 8.15.3 (single node, Docker).

Worth reading first: [Hands-on EXPLAIN ANALYZE in PostgreSQL](/en/posts/explain-analyze-postgres-thuc-hanh) (the part on `LIKE` and `pg_trgm`), to see where text search in a relational database runs out of steam.

## 1. When you need Elasticsearch

:::tradeoff[Search in PostgreSQL vs adding Elasticsearch]{level=mid}
- **PostgreSQL** (`tsvector` + GIN, `pg_trgm`, PostGIS): no extra system, data is always consistent within the same transaction, good enough for a few million rows with simple queries. Weak at: relevance scoring (BM25, per-field boosts), analyzers for many languages, search-as-you-type, spelling correction, multi-dimensional aggregations for filters (facets) over large data.
- **Elasticsearch**: built for full text, facets and geo, and scales read load by adding replicas. The cost: a cluster to operate (heap, shards, upgrades), the data is a copy that **lags** the DB (usually seconds), and you have to build the sync pipeline and handle drift yourself.
- My rule: start with PostgreSQL; move to ES when you need scoring, facets or language handling that PostgreSQL struggles with, or when search load starts hurting the transactional database. ES is never the source of truth for data that must be consistent, like room availability or money.
:::

## 2. Core concepts

- **Index**: a set of documents sharing a mapping, roughly a table. **Document**: one JSON object, roughly a row.
- **Mapping**: each field's type and how it's indexed, roughly a schema.
- **Shard**: an index is split into primary shards, each an independent Lucene index. The number of primary shards is fixed at creation.
- **Replica**: a copy of a primary shard on another node, for both fault tolerance and serving reads.
- **Segment**: each shard is made of immutable segments. New documents go into an in-memory buffer; a **refresh** writes the buffer out as a new segment and opens it for search. By default that happens every second, but only for indices that received a search in the last 30 seconds. That's why ES is called **near real-time**: a write isn't searchable straight away.
- **Translog**: a write-ahead log so that data not yet flushed to disk survives a node crash.
- Deletes and updates only mark documents in segments; small segments are **merged** in the background.

:::pitfall[Calling `?refresh=true` after every write to "see it immediately" wrecks indexing performance]{level=mid}
Every refresh creates a small segment; refreshing after each document creates thousands of them, merging never stops, and write throughput drops sharply. If one request really needs to read back what it just wrote (an admin page after saving, say), use `?refresh=wait_for` to wait for the next scheduled refresh instead of forcing one. Better still: return the freshly written data from the DB or from the write response, rather than searching for it again through ES.
:::

## 3. Where a document goes

The diagram in the course project breaks a document down by field type. Redrawn:

```mermaid
flowchart LR
  D["JSON document"] --> T["text fields<br/>name, description"]
  D --> K["keyword, numeric, date fields<br/>type, amenities, price"]
  D --> G["geo_point field<br/>location"]
  D --> S["_source<br/>original JSON"]
  T --> A["Analyzer<br/>char filter → tokenizer → token filter"]
  A --> II["Inverted index<br/>term → list of documents"]
  K --> N["Normalizer (keyword, optional)"]
  N --> II
  K --> DV["Doc values<br/>column-oriented"]
  K --> BKD["BKD tree<br/>(numbers, dates)"]
  G --> BKD
  G --> DV
  S --> SF["Stored fields<br/>(.fdt/.fdx)"]
```

| Structure | Stores | Serves | Default for |
| --- | --- | --- | --- |
| Inverted index (`.tim`, `.tip`, `.doc`, `.pos`) | term → documents, positions | `match`, `term`, `match_phrase` | text, keyword |
| BKD tree (`.kdd`, `.kdi`, `.kdm`) | multi-dimensional points | `range` on numbers and dates, `geo_distance`, `geo_bounding_box` | numbers, date, ip, geo_point |
| Doc values (`.dvd`, `.dvm`) | document → value, by column | sort, aggregations, scripts | every type except text |
| Stored fields `_source` (`.fdt`, `.fdx`) | the original JSON, compressed | returning hits, reindexing | every document |

An **inverted index** works like the index at the back of a book: for each word, the list of pages that contain it. Searching "đà lạt" means looking up two terms and intersecting two lists, without scanning any documents. It answers "which documents contain term X" very fast, but not "what's the price of document 42" (that would mean walking every term).

**Doc values** answer the reverse question: given a document, fetch a field's value, laid out by column on disk. Sorting by price, counting homestays per type and averaging prices all read doc values. `text` fields don't have doc values by default, so you can't sort or aggregate on them (section 5).

## 4. Analyzers: turning text into terms

An analyzer has three stages:

1. **Character filters** (zero or more): rewrite the character stream, e.g. strip HTML tags or replace `&` with `and`.
2. **Tokenizer** (exactly one): split into tokens and record positions. `standard` splits on Unicode word boundaries.
3. **Token filters** (zero or more): change tokens, e.g. lowercase, remove diacritics, drop stop words, add synonyms, stem.

The default `standard` analyzer is just the `standard` tokenizer plus the `lowercase` filter. For Vietnamese it keeps the diacritics, so users typing without them find nothing. I ran `_analyze` on the same sentence:

```json
POST homestays_v1/_analyze
{ "analyzer": "standard", "text": "Nhà gỗ Đà Lạt, view đồi thông!" }
→ ["nhà", "gỗ", "đà", "lạt", "view", "đồi", "thông"]

POST homestays_v1/_analyze
{ "analyzer": "vi_folded", "text": "Nhà gỗ Đà Lạt, view đồi thông!" }
→ ["nha", "go", "da", "lat", "view", "doi", "thong"]
```

`vi_folded` is a custom analyzer: the `standard` tokenizer + `lowercase` + `asciifolding`. `asciifolding` maps accented characters to ASCII, including `đ` → `d`. That's how "nha go da lat" matches "Nhà gỗ Đà Lạt": the query returned h1 with a score of 2.647 and h2 ("Căn hộ trung tâm Đà Lạt") with 0.918.

The analyzer runs **both at index time and at search time**: the query string goes through the same analyzer (or through a `search_analyzer` if you declare one). If the two sides differ, the terms never meet.

:::pitfall[Folding away all diacritics makes different Vietnamese words collide]{level=mid}
With `asciifolding`, "bàn" (table), "bán" (sell) and "bạn" (friend) all become `ban`, and "Đà Lạt" collides with "da lát". Searching without diacritics is convenient, but exact matches with diacritics should rank higher. The usual approach is a multi-field: one subfield keeps diacritics (`standard`), one folds them (`vi_folded`), and a `multi_match` queries both with a higher boost on the one that keeps them. The `standard` tokenizer also splits by syllable and doesn't understand compound words ("Đà Lạt" is two tokens), so use `match_phrase` or `shingle` when order matters; Vietnamese word-segmentation plugins are community plugins, not Elastic's, which matters when you upgrade.
:::

A **normalizer** is the `keyword` equivalent: no tokenizing, only per-character filters such as `lowercase` and `asciifolding`. It lets a `term` query on `city` match whether the data says "Đà Lạt" or "da lat".

## 5. Designing the homestay mapping

The original mapping in the course project gets a lot right (text with a keyword subfield, a normalizer for property type, `geo_point`, images with `index: false`, bulk-loading tips), but three things need fixing: the average price uses `float_range`, `host` is an object while arrays of objects need `nested`, and it sets 2 shards for a small index. My rewrite, which I ran:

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

The reasoning behind each choice:

- `"dynamic": "strict"`: documents with unknown fields are rejected (`strict_dynamic_mapping_exception`) instead of ES guessing a type. Dynamic mapping is handy for experiments but often guesses wrong (numeric strings become `long`, dates become `text`) and can create thousands of fields when the data has dynamic keys.
- `homestay_id` is `keyword`, not a number: ids are only used for exact lookups, and `term` queries on `keyword` are usually faster than on numbers (numbers are optimised for `range`).
- `name` is `text` for searching, plus `name.raw` as `keyword` for sorting by name and for aggregations.
- `nightly_price` is `long` because VND has no fractional part. For currencies with decimals, use `scaled_float` (stored as an integer after multiplying by `scaling_factor`, compresses better than `float` and avoids binary rounding surprises in comparisons) or store the smallest unit as a `long`.
- `rating` is a `scaled_float` with `scaling_factor: 100`: 4.87 is stored as 487.
- `images` only needs to be returned, never searched or sorted: `index: false` and `doc_values: false`, so it lives only in `_source`. A query on it is rejected: "Cannot search on field [images] since it is not indexed nor has doc values".
- `number_of_shards: 1`: Elastic's guidance is 10–50 GB per shard and under roughly 200 million documents. A few hundred thousand homestays are a few GB, so one shard is plenty; many small shards make every query fan out to more shards and cost heap for metadata.

### Range fields are for ranges, not single numbers

The original mapping declares the average price as `float_range`. A range field stores **an interval** (lower and upper bound), for data that is itself a range: a homestay's price range across seasons, opening hours, an IP block. A single number like an average price should be a numeric type.

I tried a `price_range` field (`long_range`) with three homestays: h1 700k–1.2M, h2 500k–650k, h3 3M–5M:

| Query on `price_range` | Result |
| --- | --- |
| `range` 550k–800k, `relation: intersects` (price range overlaps the budget) | h1, h2 |
| `range` 400k–1.3M, `relation: within` (price range entirely inside the budget) | h1, h2 |
| `sort` by `price_range` | sort values are meaningless byte strings |
| `sort` by `nightly_price` | 600000, 850000, 3500000 |

:::pitfall[Using `float_range` for a single value breaks sorting and aggregations]{level=mid}
A range field stores an interval, so it only fits data that is an interval (seasonal min and max price, opening hours). Store an "average price" as `float_range` and you can't sort on it: on Elasticsearch 8.15 I sorted on a range field and got internal byte strings as sort values, in an order that has nothing to do with price; the current docs say sorting on a range field is rejected with a 400. Aggregations are limited to `histogram` and `cardinality`. A single price should be a `long` (VND) or `scaled_float`; if you also need the range, add a separate range field next to it.
:::

### Object vs nested

ES has no notion of objects nested inside a Lucene document: objects are **flattened** into dotted field names. For a single object like `host`, that's fine. For an **array of objects**, the link between fields of the same element is lost.

I tested the same room data, `[{bed: double, guests: 2}, {bed: single, guests: 1}]`, stored once as an object (`rooms_flat`) and once as `nested` (`rooms`), and asked "is there a double-bed room for 1 guest?":

```json
// object: flattened into rooms_flat.bed = [double, single], rooms_flat.guests = [2, 1]
{ "query": { "bool": { "filter": [
  { "term": { "rooms_flat.bed": "double" } },
  { "term": { "rooms_flat.guests": 1 } } ] } } }
→ h1   (wrong: there is no double-bed room for 1 guest)

// nested: each element is its own hidden document
{ "query": { "nested": { "path": "rooms", "query": { "bool": { "filter": [
  { "term": { "rooms.bed": "double" } },
  { "term": { "rooms.guests": 1 } } ] } } } } }
→ (no hits, correct)
```

:::pitfall[An array of objects mapped as `object` gives wrong results when you filter several fields of one element]{level=mid}
The `object` type flattens the array into one value array per field (`rooms.bed = [double, single]`, `rooms.guests = [2, 1]`), so "bed = double and guests = 1" matches across two different elements. Use `nested` when you query several fields of the same element. The price: every nested element is a hidden Lucene document (a homestay with 100 rooms becomes 101 documents), `nested` queries are slower, and there are default limits of 10,000 nested objects per document and 100 nested fields per index. A single (non-array) object like `host` can stay `object`.
:::

:::tradeoff[Nested, denormalised flags, or a separate index for child data]{level=senior}
- **`nested`**: correct per-element queries, and the child data travels with the parent. But updating one element reindexes the whole parent and all its hidden documents; a poor fit for children that change often or are numerous (reviews, daily price calendars).
- **Denormalise into flat fields**: precompute what you filter on (`has_double_bed_for_two: true`, `max_room_guests: 2`). The fastest queries, but every new kind of filter needs a new field, recomputed whenever the logic changes.
- **A separate index** for the children (a `reviews` index with `homestay_id`): independent updates, unlimited count; the price is two queries, or a `join` field (parent-child, slower still).
- For homestays: rooms are few and rarely change → `nested` or precomputed fields. Reviews are many and keep coming → a separate index, with the homestay document holding just `rating` and `review_count`.
:::

## 6. Search queries

The main query behind the search page, which I ran:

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

The result: h1, with a sort value of 2,180 m. A few points:

- `must` takes part in scoring (BM25); `filter` is yes/no only, **doesn't score and is cached** per segment. Every condition unrelated to relevance (city, guests, amenities, radius) belongs in `filter`.
- The `term` on `city` matches because the `lower` normalizer turns both "Đà Lạt" in the query and "da lat" in the data into `da lat`.
- `geo_distance` uses the `geo_point` BKD tree and computes distance on a sphere, so it doesn't suffer the distortion you get when measuring distance in Web Mercator (SRID 3857), as the original PostGIS query does.
- The facets on the left run on doc values: a `terms` aggregation on `type` gives `apartment 1, cabin 1, villa 1`, and the `avg` of `nightly_price` is 1,650,000.

:::pitfall[Sorting or aggregating on a `text` field is rejected]{level=junior}
`text` fields have no doc values by default. I sorted on `name` and got "Fielddata is disabled on [name]... Please use a keyword field instead". Turning on `fielddata: true` builds column data from the inverted index **on the heap**, which is very memory-hungry, and it sorts by individual tokens rather than the whole string. The right fix: a `keyword` multi-field, `name.raw`, and sort on that.
:::

:::pitfall[`from` + `size` can't page deeper than 10,000 hits]{level=mid}
To return the page `from=9990, size=10`, every shard has to fetch its top 10,000 hits and send them to the coordinating node, which merges them and throws away 9,990. That's why `index.max_result_window` defaults to 10,000 and deeper requests are rejected. For "load more" or iterating over many hits, use `search_after` with a unique sort value (add `homestay_id` as a tie-breaker) plus a point-in-time (PIT) so results don't shift between pages. It's the same idea as keyset pagination in SQL.
:::

### Daily availability doesn't belong in ES

The original project's PostgreSQL search joins the `homestay_availability` table (one row per night) to keep only homestays free on every night. Moving the calendar into ES sounds tempting, but it changes with every booking, and each change reindexes the document (with `nested`, the whole tree). The usual approach: ES narrows down candidates by text, location, amenities and guests and returns a few hundred ids; PostgreSQL checks nightly availability for exactly those ids and is where rooms are locked when booking. You can put coarser data into ES (fully booked periods as a `date_range`, say) to pre-filter, as long as the final check happens in the database.

## 7. Syncing from PostgreSQL

PostgreSQL is the source of truth; ES is a copy for searching. Three ways to keep it in sync:

| Approach | How | Problem |
| --- | --- | --- |
| Dual write | the service writes to the DB, then calls ES | DB commits but ES fails (or vice versa) and they drift for good; two concurrent requests can write ES out of order |
| Outbox | the same transaction writes the DB row and an outbox row; a worker reads the outbox and writes ES | a bit more lag, needs a worker |
| CDC | Debezium reads PostgreSQL's WAL, pushes events through Kafka, a consumer writes ES | Kafka and Debezium to operate |

Whichever you pick, two techniques make writes to ES safe under duplicates and reordering:

- **Idempotent writes**: use `homestay_id` itself as the document `_id`, so writing it again any number of times gives the same document.
- **External versioning**: send the DB row's `version` with the write (`?version=17&version_type=external`). ES rejects a version lower than or equal to the stored one, so a stale event arriving late can't overwrite newer data. I tried it: writing version 17 succeeded, then writing version 16, or 17 again, both got `version_conflict_engine_exception`; the consumer treats that error as "a newer version is already there" and skips it without retrying.

:::tradeoff[Changing a mapping: reindex into a new index behind an alias instead of editing in place]{level=mid}
You can't change the type of an existing field (from `object` to `nested`, or its analyzer), and the number of primary shards is fixed. The approach: the application always reads and writes through an **alias** (`homestays` → `homestays_v1`). To change the mapping, create `homestays_v2`, reindex (the `_reindex` API or rerunning the load from the DB), have the sync pipeline write to both during the switch, then move the alias to `v2` in one atomic `_aliases` call and delete `v1` once you're sure. Without an alias, renaming the index means changing code everywhere, plus downtime.
:::

For the initial load of millions of documents (like the course's data generator script), Elastic's docs recommend: use `_bulk` with batches of a few MB up to a few tens of MB, growing the batch until throughput stops improving; set `refresh_interval: -1` and `number_of_replicas: 0` during the load and restore them afterwards; let ES generate ids if you don't need fixed ones (it skips the duplicate-id check); and back off exponentially when you get a `429`.

## Exercises

### Exercise 1: A mapping for reviews

Task: add reviews: each review has an author, 1–5 stars, Vietnamese text and a date. You need to search reviews by content, filter by stars, and show the average rating on the homestay search page. Design the mapping.

Solution: use a separate index, `reviews_v1` (alias `reviews`), rather than `nested` inside homestays, because reviews are numerous and keep arriving:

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

The average rating and review count are computed in PostgreSQL (or by a periodic aggregation) and written to the homestay document's `rating` and `review_count`, so the search page never has to query the review index. `content` keeps diacritics for precise ranking, and the `content.folded` subfield drops them so users typing without diacritics still find matches. I ran it: a `multi_match` for "chu nha than thien" on `["content^2", "content.folded"]` found the review "Phòng sạch, chủ nhà thân thiện" ("Clean room, friendly host").

### Exercise 2: Why did this homestay match?

Task: the query "homestays with a room for 4 guests with a double bed" returns a homestay that has only two rooms: `{bed: double, guests: 2}` and `{bed: bunk, guests: 4}`. Explain and fix it.

Solution: `rooms` is an `object`, flattened into `rooms.bed = [double, bunk]` and `rooms.guests = [2, 4]`, so "bed = double" matches the first element and "guests = 4" the second. Fix: change `rooms` to `nested` and use a `nested` query. Since a field's type can't change in place, create `homestays_v2` with the new mapping, reindex, and switch the alias. If this is the only such filter you need, you could instead precompute a `keyword` field `room_types` with values like `"double:2", "bunk:4"` and filter with a `term` on `"double:4"`.

### Exercise 3: Review the original mapping

Task: a mapping has `avg_price` as `float_range`, `host` as an object containing a `languages` array, 2 primary shards for 200,000 documents, and `title` as `text` with `fields.keyword`. Point out the problems.

Solution: `avg_price` is a single number and should be a `scaled_float`, or a `long` in the smallest unit; otherwise you can't sort or aggregate on it. `host` is a single object, so `object` is fine; `languages` is an array of plain values (`keyword`), not of objects, so it doesn't need `nested` either; `nested` is only for arrays of objects queried on several fields of the same element. 200,000 documents are a few GB, so 1 primary shard (plus replicas) fits the 10–50 GB per shard guidance. `title` with a `keyword` subfield is right: search on `title`, sort and aggregate on `title.keyword`.

## Interview questions

### Junior

:::interview[What is an inverted index?]{level=junior}
A structure that maps each term to the list of documents containing it (with positions), like the index at the back of a book. Searching for a word means looking up the term and reading its list instead of scanning every document, which is why full-text search is fast. It's not suited to "what value does this document have" questions; doc values handle those.
:::

:::interview[How do `text` and `keyword` differ?]{level=junior}
`text` goes through an analyzer and is split into tokens, for full-text search with `match`. `keyword` keeps the whole string (optionally through a normalizer), for exact `term` filters, sorting and aggregations. If a field needs both, use a multi-field: `name` as `text` and `name.raw` as `keyword`.
:::

### Mid

:::interview[What's inside an analyzer? How do you support Vietnamese search without diacritics?]{level=mid}
Character filters (zero or more) rewrite the text, a tokenizer (exactly one) splits it into tokens, and token filters (zero or more) modify the tokens. For diacritic-insensitive search, use an analyzer with `lowercase` + `asciifolding` (which also maps `đ` to `d`) at both index and search time. Keep an extra subfield with diacritics and boost it so exact matches rank higher, since folding makes many different words collide.
:::

:::interview[When do you use `nested` instead of `object`?]{level=mid}
When the field is an array of objects and you filter on several conditions within the same element. `object` flattens the array, so conditions match across different elements. `nested` stores each element as its own hidden document, which is correct but costlier: more documents, slower queries, updating one element reindexes the whole parent, and there are limits on how many you can have.
:::

:::interview[How do `must` and `filter` differ in a `bool` query?]{level=mid}
`must` clauses have to match and contribute to the relevance score. `filter` clauses have to match but don't score, and their results are cached per segment, so repeated queries are faster. Yes/no conditions (city, price range, radius) belong in `filter`; only the text that needs ranking goes in `must`.
:::

:::interview[Why can't I find a document right after indexing it?]{level=mid}
New documents sit in a buffer; only after a refresh (every second by default, for indices that are being searched) do they become a searchable segment, which is why ES is near real-time. Don't force a refresh after each write, because that creates lots of tiny segments; if you must, use `refresh=wait_for` for that one request, or read the freshly written data from the DB.
:::

### Senior

:::interview[How do you keep Elasticsearch correctly in sync with PostgreSQL?]{level=senior}
Avoid dual writes from the service: if the DB commits and ES fails, they drift for good, and concurrent requests can write out of order. Use an outbox in the same transaction, or CDC (Debezium reading the WAL into Kafka). Make ES writes idempotent with `_id` = primary key, and send `version_type=external` with the row's version so stale events arriving late are rejected. Add a periodic reconciliation job comparing counts or checksums, and keep a full reindex-from-DB path for when you need it.
:::

:::interview[You need to change a field's analyzer on a production index. How?]{level=senior}
It can't be changed in place. The application should read and write through an alias. Create a new versioned index with the new mapping, reindex from the old index or reload from the DB, have the sync pipeline write to both meanwhile (or replay changes made after the reindex started), check counts and search quality, then swap the alias atomically with `_aliases`, keeping the old index for a while in case you need to roll back.
:::

:::interview[How do you choose the number of shards for an index?]{level=senior}
From the expected size: Elastic recommends 10–50 GB per shard and under about 200 million documents. A small index gets 1 primary shard; many small shards make every query fan out further and cost heap for metadata. The primary count is fixed at creation and can only change via split, shrink or reindex, so for data that grows over time (logs, events) use time-based indices or data streams with rollover instead of guessing up front. Read capacity grows with replicas, not with more primaries.
:::

:::interview[Should daily room availability go into Elasticsearch?]{level=senior}
Not as the deciding source. Availability changes with every booking, each change reindexes a document, and ES lags the DB by seconds, so it can show rooms that are already taken. A sensible split: ES narrows candidates by text, location and amenities; PostgreSQL checks nightly availability for those ids and takes the locks when booking. You can put coarse information into ES to pre-filter, but the final check has to be in the database.
:::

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

---

*Notes based on the Advanced Backend course (Ronin Engineer), rewritten in my own words.*
