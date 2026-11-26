---
title: "In Elasticsearch, how do must and filter differ, when do you use nested, and why isn't a new document searchable immediately?"
level: mid
access: pro
order: 1180
tags: [elasticsearch, query, mapping]
posts: [elasticsearch-indexing-co-ban]
related: [elasticsearch-inverted-index-text-keyword, sync-database-to-elasticsearch]
---

## Short answer

Inside `bool`, both `must` and `filter` have to match, but only `must` contributes to the relevance score; `filter` is unscored and cached, so every yes/no condition (city, price range, status) belongs in `filter`. Use `nested` when a field is an array of objects and several conditions must match the same element. A new document is not searchable right away because ES is near real-time: it becomes visible after the next refresh (every 1 second by default).

## Deep dive

### must vs filter

```json
{ "query": { "bool": {
    "must":   [ { "match": { "name": "homestay đà lạt view đồi" } } ],
    "filter": [ { "term":  { "city": "da-lat" } },
                { "range": { "price": { "lte": 1500000 } } } ] } } }
```

The text to rank goes in `must`; filters in `filter` are faster (per-segment bitset cache) and do not distort scores.

### object vs nested

Arrays of objects are flattened by default: `rooms.type = ["double","single"]`, `rooms.price = [900, 400]`, so "a double room under 500" wrongly cross-matches. `nested` stores each element as a hidden document, which is correct but costly: more documents, slower `nested` queries, updating one element reindexes the whole parent, and the `index.mapping.nested_objects.limit` (10,000 by default). If elements change often, consider a separate index.

### Refresh

New documents sit in a buffer; a refresh creates a new segment that makes them searchable. Do not force `refresh=true` after every write: it creates many tiny segments and merge overhead. If needed, use `refresh=wait_for` for that one request, or read the just-written data from the DB. For large bulk loads, set `refresh_interval: -1` and re-enable afterwards.

## Tips & follow-ups

- `GET` by `_id` is real-time and does not wait for a refresh; only search is affected.
- `should` in a `bool` that also has `filter`/`must` is optional by default and only adds score.
- Senior point: splitting user search parameters into `must` (text) and `filter` (facets) is the easiest performance win.
- **Common misconception:** `refresh` equals `flush` — refresh makes data searchable, flush makes it durable on disk (the translog provides durability before that).
