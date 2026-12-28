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
### When to use Elasticsearch instead of PostgreSQL
Start with PostgreSQL. Move to Elasticsearch when you need results ranked by relevance and counts for each filter (facets).

- PostgreSQL has `tsvector` built in and can add `pg_trgm` and PostGIS
- Elasticsearch is strong at full-text, facets and distance filters
- Always read money and availability from the database

### Inverted index, doc values and BKD tree
Elasticsearch stores each field in the structure that suits its queries. A `text` field has no **doc values**, so you can't sort or aggregate on it.

| Structure | Serves |
| --- | --- |
| Inverted index (term → documents) | `match`, `term` |
| Doc values (columnar) | Sort, aggregations |
| BKD tree | Number, date, geo ranges |
| `_source` | Returning the JSON, reindexing |

### Searching Vietnamese without accents using `asciifolding`
An **analyzer** cuts text into words, both when indexing and when searching. The `standard` analyzer keeps accents, so add the `asciifolding` filter.

```mermaid
flowchart TD
  A["Nhà gỗ Đà Lạt"] --> B["standard tokenizer"]
  B --> C["lowercase"]
  C --> D["asciifolding"]
  D --> E["nha, go, da, lat"]
```

### Choosing field types, `must` and `filter`
Pick a field type by how you query it. Text that needs ranking goes in `must`, and yes-or-no conditions go in `filter`, which skips scoring.

| Need | Field type |
| --- | --- |
| Search and sort by name | `text` + `name.raw` `keyword` |
| Filter several fields on the same array element | `nested` |
| A price that is one number | `long` |
| Image links that are only returned | `index: false` |

### Syncing PostgreSQL to Elasticsearch
PostgreSQL holds the original data and Elasticsearch is a copy. Sync with an **outbox** or **CDC**, and don't write to both in one method.

- Use the primary key as `_id` so repeated writes add no new document
- `version_type=external` rejects old events that arrive late
- To change a mapping, create a new index, reindex, then move the alias

### Remember
- Use `text` for search, `keyword` for filtering and sorting.
- A new document can be found after the next refresh.
- Store names both with and without accents.
- The application always reads and writes through an alias.
### Interview points
- How do `text` and `keyword` differ? → `text` is analyzed for search, `keyword` keeps the whole string for filtering.
- When do you use `nested`? → When filtering several fields on the same array element.
- How do you sync from the database? → Outbox or CDC, primary key as `_id`, plus a version.
### Common mistakes
- Calling `?refresh=true` after every write makes writing much slower.
- With an array left as `object`, filters match the wrong elements.
- Storing only the unaccented name turns "bàn", "bán", "bạn" into one word.
::::

A homestay booking site needs a search box: typing "nha go da lat" without accents should still find "Nhà gỗ Đà Lạt", with filters for price, number of guests and a 5 km radius. PostgreSQL can do much of this with `tsvector`, `pg_trgm` and PostGIS, and I would still start there. This team had reached the point of needing results ranked by relevance and homestay counts for each filter, so they moved to Elasticsearch.

The first mapping was written in an afternoon and worked right away. A few days later users reported three bugs: typing without accents found nothing, sorting by price came out jumbled, and filtering for "double bed, 4 guests" showed homestays with no such room. They come from three different places: the analyzer, the type of the price field, and the way the array of rooms is stored.

## Analyzers and the inverted index with Vietnamese accents

Elasticsearch doesn't search a `text` field as a whole sentence. The sentence goes through an analyzer, is cut into words, and goes into the inverted index, where each word comes with the list of documents that contain it. What the user types goes through the same analyzer and is looked up there.

The default analyzer, `standard`, keeps the accents. "Nhà gỗ Đà Lạt" becomes `nhà, gỗ, đà, lạt`, and "da lat" matches none of them. Add the `asciifolding` filter and the index holds `nha, go, da, lat`, with `đ` turned into `d` as well.

Remove every accent, though, and "bàn" (table), "bán" (sell) and "bạn" (friend) become one word. So store the name twice, once with accents and once without, and give the accented version a higher score. People who type the accents get closer results, and people who don't still find the place.

## Doc values for sorting, BKD trees for range filters

The inverted index is fast to search but can't sort. For sorting and counting, Elasticsearch keeps another copy organised by column, called doc values. For filtering by ranges of numbers, dates and coordinates, it uses a structure called a BKD tree:

```mermaid
flowchart LR
  D["JSON document"] --> T["text field"] --> A["Analyzer"] --> II["Inverted index: search"]
  D --> K["keyword, number, date"] --> DV["Doc values: sort, aggregate"]
  K --> BKD["BKD tree: range, geo"]
  D --> S["_source: return original JSON"]
```

A `text` field has no doc values. To sort by name, add a `keyword` sub-field, often called `name.raw`, where the string is kept whole. Don't turn on `fielddata: true` to sort a `text` field, because it uses a lot of memory and sorts by the separate words.

The price bug was a field type too. The team used `float_range` for the average price, which sounds right because "prices fall in a range", but that type stores a range with two ends, such as seasonal prices. For a single number, use `long`.

## Using `nested` to filter each element of an object array

Say a homestay has two rooms: one with a double bed for 2 guests, one with bunk beds for 4. An array of rooms is an `object` by default, and Elasticsearch flattens it into two separate lists: the bed types and the guest numbers. Filter for "double bed" and "4 guests" and each list contains the value, so the homestay matches even though it has no such room.

With `nested`, each room becomes a hidden child document and the conditions are checked room by room. In return, editing one room rewrites the whole homestay, so don't use `nested` for things that change all the time, such as reviews.

When you write a query, put only text that needs ranking in `must`. Yes-or-no conditions go in `filter`, which skips scoring and can be cached. This one was run on Elasticsearch 8.15:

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

## Syncing PostgreSQL to Elasticsearch and the refresh delay

The data in Elasticsearch is always a little behind the database. A document you have just written can be found only after the next refresh, about one second by default. Forcing `?refresh=true` on every write makes writing much slower.

The sync from PostgreSQL has a delay too, and can be interrupted. If you write to the database and then call Elasticsearch in the same method, sooner or later the two disagree. Use an outbox or CDC, take the primary key as the `_id`, and send a version with `version_type=external` so that an old event arriving late can't overwrite newer data. [This question on syncing](https://steelreed.com/en/interview/data-modeling/sync-database-to-elasticsearch/) covers it in detail.

The type of an existing field can't be changed in place, so let the application read and write through an alias from day one. To change the mapping, create a new index, copy the data over, then move the alias. And ask PostgreSQL whether a room is free. Elasticsearch narrows things down to a few hundred homestays; the database checks the calendar and locks the room when someone books.

## Exercises

### Exercise 1: Fix an `object` array filter that matches the wrong room

The query "room for 4 guests with a double bed" returns a homestay that only has `{bed: double, guests: 2}` and `{bed: bunk, guests: 4}`. Propose a fix for an index already running in production.

::::deep[Solution for Exercise 1]
`rooms` is an `object`, so it was flattened into `rooms.bed = [double, bunk]` and `rooms.guests = [2, 4]`. "double" matches the first room and "4" matches the second.

Change `rooms` to `nested` and rewrite the filter as a `nested` query. A field type can't be changed in place, so create `homestays_v2`, reindex, then move the alias.

If this is the only filter of its kind on the site, there is a lighter way: precompute a `keyword` field called `room_types` with `["double:2", "bunk:4"]`, and filter with a `term` on `"double:4"`.
::::

### Exercise 2: Store reviews as `nested` or in a separate index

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
