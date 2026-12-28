---
title: "Elasticsearch: analyzers, the inverted index, doc values and a mapping for homestay search"
description: "Typing \"nha go da lat\" should find \"Nhà gỗ Đà Lạt\", and filtering for a double bed for 4 guests shouldn't return rooms that don't exist. We go through the bugs of a first mapping to see where Elasticsearch keeps data and how it searches."
date: 2026-11-18
area: database
level: mid
access: pro
kind: concept
series: backend-advanced
tags: [elasticsearch, inverted-index, analyzer, doc-values, nested-mapping, full-text-search]
---

:::summary
Elasticsearch stores the same field in several places, each serving one kind of query, so with the wrong field type your search, filter or sort goes wrong without any warning. Use `text` for words to search, `keyword` for values to filter and sort, and `nested` for arrays you filter element by element. It is a copy that runs behind your database, so never ask it whether a room is still free.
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

A homestay booking site needs a search box: typing "nha go da lat" without accents should still find "Nhà gỗ Đà Lạt", with filters for price, number of guests and a 5 km radius. PostgreSQL can do much of this with `tsvector`, `pg_trgm` and PostGIS, and I would still start there. This team had reached the point of needing results ranked by relevance and homestay counts for each filter, so they moved to Elasticsearch.

The first mapping was written in an afternoon and worked right away. A few days later there were three complaints: typing without accents found nothing, sorting by price came out jumbled, and filtering for "double bed, 4 guests" showed homestays with no such room. Each one points to a different place inside.

## How "Đà Lạt" is stored

A `text` field isn't kept as a whole sentence for searching. It goes through an analyzer, is cut into words, and goes into the inverted index, which works like the index at the back of a book: each word with the list of documents that contain it. What the user types goes through the same analyzer and is looked up there.

The default analyzer, `standard`, keeps the accents. "Nhà gỗ Đà Lạt" becomes `nhà, gỗ, đà, lạt`, and "da lat" matches none of them. Add the `asciifolding` filter and the index holds `nha, go, da, lat`, with `đ` turned into `d` as well.

Remove every accent, though, and "bàn" (table), "bán" (sell) and "bạn" (friend) become one word. So store the name twice, once with accents and once without, and give the accented version a higher score. People who type carefully get closer results, and everyone else still finds the place.

## Sorting and filtering use a different place

The inverted index is fast to search but can't sort. For sorting and counting, Elasticsearch keeps another copy organised by column, called doc values, while ranges of numbers, dates and coordinates have a structure called a BKD tree:

```mermaid
flowchart LR
  D["JSON document"] --> T["text field"] --> A["Analyzer"] --> II["Inverted index: search"]
  D --> K["keyword, number, date"] --> DV["Doc values: sort, aggregate"]
  K --> BKD["BKD tree: range, geo"]
  D --> S["_source: return original JSON"]
```

A `text` field has no doc values. To sort by name, add a `keyword` sub-field, often called `name.raw`, where the string is kept whole. If someone suggests `fielddata: true` as a shortcut, say no: it eats memory and sorts by the separate words.

The price bug was a field type too. The team used `float_range` for the average price, which sounds right because "prices fall in a range", but that type stores a real range, such as seasonal prices. For a single number, use `long`.

## One room's bed, another room's guests

A homestay has two rooms: one with a double bed for 2 guests, one with bunk beds for 4. An array of rooms is an `object` by default, and Elasticsearch flattens it into two separate lists: the bed types and the guest numbers. Ask for "double bed" and "4 guests" and both are present, so it matches.

With `nested`, each room becomes a hidden child document and the conditions are checked room by room. In return, editing one room rewrites the whole homestay, so don't use `nested` for things that change all the time, such as reviews.

There is one habit worth keeping when writing queries: only text that needs ranking goes in `must`, and yes-or-no conditions go in `filter`, which skips scoring and can be cached. This one was run on Elasticsearch 8.15:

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

## Always a little behind the database

A document you have just written can be found only after the next refresh, about one second by default. Forcing `?refresh=true` on every write makes writing much slower.

The road from PostgreSQL has a delay too, and can break. If you write to the database and then call Elasticsearch in the same method, sooner or later the two disagree. Use an outbox or CDC, take the primary key as the `_id`, and send a version with `version_type=external` so that an old event arriving late can't overwrite newer data. [This question on syncing](https://steelreed.com/en/interview/data-modeling/sync-database-to-elasticsearch/) covers it in detail.

The type of an existing field can't be changed in place, so let the application read and write through an alias from day one. To change the mapping, create a new index, copy the data over, then move the alias. And ask PostgreSQL whether a room is free. Elasticsearch narrows things down to a few hundred homestays; the database checks the calendar and locks the room when someone books.

## Exercises

### Exercise 1: Read a wrong result

The query "room for 4 guests with a double bed" returns a homestay that only has `{bed: double, guests: 2}` and `{bed: bunk, guests: 4}`. Propose a fix for an index already running in production.

::::deep[Solution for Exercise 1]
`rooms` is an `object`, so it was flattened into `rooms.bed = [double, bunk]` and `rooms.guests = [2, 4]`. "double" matches the first room and "4" matches the second.

Change `rooms` to `nested` and rewrite the filter as a `nested` query. A field type can't be changed in place, so create `homestays_v2`, reindex, then move the alias.

If this is the only filter of its kind on the site, there is a lighter way: precompute a `keyword` field called `room_types` with `["double:2", "bunk:4"]`, and filter with a `term` on `"double:4"`.
::::

### Exercise 2: Where to put reviews

AI suggests putting reviews inside the homestay document as `nested`. A review has Vietnamese text, a star rating and a date, and the search page needs the average rating. What do you choose?

::::deep[Solution for Exercise 2]
I wouldn't use `nested` here. There are many reviews and new ones keep coming, and each one would rewrite the homestay with all its child documents.

Create a separate index `reviews_v1` with `homestay_id`, `stars` (`byte`), `content` (`text` with accents, plus a `folded` sub-field without them) and `created_at`. Compute the average and the count in PostgreSQL and write them to `rating` and `review_count` on the homestay, so the search page doesn't have to ask a second index.

If each homestay had only a few reviews that rarely change, `nested` would be simpler.
::::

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
