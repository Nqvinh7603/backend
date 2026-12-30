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

A homestay booking site moved to Elasticsearch because it needed results ranked by relevance and homestay counts for each filter. Until you need that, start with PostgreSQL (`tsvector`, `pg_trgm`, PostGIS). A few days later users reported three bugs: "nha go da lat" didn't find "Nhà gỗ Đà Lạt", sorting by price was jumbled, and "double bed, 4 guests" showed homestays with no such room.

## Analyzers and the inverted index with Vietnamese accents

**Elasticsearch searches the words an analyzer cuts out, so if the analyzer keeps accents, typing without them matches nothing.**

The words go into the inverted index, where each word comes with the list of documents that contain it. What the user types goes through the same analyzer.

| Analyzer | "Nhà gỗ Đà Lạt" becomes | Does "da lat" match? |
| --- | --- | --- |
| `standard` (default) | `nhà, gỗ, đà, lạt` | No |
| With `asciifolding` | `nha, go, da, lat` | Yes |

Keep only the version without accents and "bàn" (table), "bán" (sell) and "bạn" (friend) become one word. Store both and score the accented one higher.

## Doc values for sorting, BKD trees for range filters

**Each storage structure serves one kind of query, so choose a field's type by what you will do with it.**

```mermaid
flowchart LR
  D["JSON document"] --> T["text field"] --> A["Analyzer"] --> II["Inverted index: search"]
  D --> K["keyword, number, date"] --> DV["Doc values: sort, aggregate"]
  K --> BKD["BKD tree: range, geo"]
  D --> S["_source: return original JSON"]
```

| Need | Use | Avoid |
| --- | --- | --- |
| Sort by name | A `keyword` sub-field, often `name.raw` | `fielddata: true` on `text`: uses a lot of memory and sorts by separate words |
| Filter and sort by price | `long` for a single number | `float_range`, which stores a range with two ends, such as seasonal prices |

A `text` field has no doc values, the column-organised copy used for sorting and counting. The price bug came from using `float_range` for the average price.

## Using `nested` to filter each element of an object array

**An `object` array is flattened, so conditions match across different elements. `nested` checks them element by element.**

A homestay has a double-bed room for 2 guests and a bunk-bed room for 4. Filter for "double bed" and "4 guests":

| Type | How it is stored | Result |
| --- | --- | --- |
| `object` (default) | Two separate lists: bed types, guest numbers | Matches by mistake |
| `nested` | Each room is a hidden child document | No match, correct |

In return, editing one room rewrites the whole homestay. Don't use `nested` for things that change all the time, such as reviews.

Text that needs ranking goes in `must`. Yes-or-no conditions go in `filter`, which skips scoring and can be cached (Elasticsearch 8.15):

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

**Elasticsearch is always a little behind the database, so use it to search and ask PostgreSQL whether a room is free.**

- A new document can be found only after the next refresh, about one second. Forcing `?refresh=true` on every write makes writing much slower.
- Don't write to the database and call Elasticsearch in the same method; sooner or later they disagree. Use an outbox or CDC, see [this question on syncing](https://steelreed.com/en/interview/data-modeling/sync-database-to-elasticsearch/).
- Take the primary key as `_id` and send a version with `version_type=external`, so a late old event can't overwrite newer data.
- A field's type can't be changed in place. Read and write through an alias from day one; to change the mapping, create a new index, copy the data, then move the alias.

Elasticsearch narrows things down to a few hundred homestays; the database checks the calendar and locks the room at booking.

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
