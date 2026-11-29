---
title: "In Elasticsearch, how do must and filter differ, when do you use nested, and why isn't a new document searchable immediately?"
level: mid
access: pro
order: 820
subtopic: elasticsearch
tags: [elasticsearch, query, mapping]
posts: [elasticsearch-indexing-co-ban]
related: [elasticsearch-inverted-index-text-keyword, sync-database-to-elasticsearch]
---

## Short answer

In a `bool`, both `must` and `filter` **must match**, but only `must` **contributes to the relevance score**; `filter` **isn't scored and is cached**. Every yes/no condition (city, price range, status) belongs in `filter`. Use **`nested`** when a field is an array of objects and several conditions must match **on the same element**. A just-written doc isn't found because ES is **near real-time**: it waits for the next **refresh** (every 1 second by default).

## 1. How do `must` and `filter` differ?

```json
{ "query": { "bool": {
    "must":   [ { "match": { "name": "homestay da lat hill view" } } ],
    "filter": [ { "term":  { "city": "da-lat" } },
                { "range": { "price": { "lte": 1500000 } } } ] } } }
```

| Clause | Must match | Scored | Cached |
|---|---|---|---|
| `must` | Yes | Yes | No |
| `filter` | Yes | No | Yes (bitset per segment) |
| `should` (with `must`/`filter` present) | No | Adds score | No |

## 2. Why do you need `nested`?

Arrays of objects are **flattened** by default:

```text
rooms.type  = ["double", "single"]
rooms.price = [900, 400]
"double room under 500" → cross-matches, WRONG
```

`nested` stores each element as a **separate hidden document**, so it's correct, but it costs:

- More documents, slower `nested` queries.
- Changing one element means **reindexing the whole parent**.
- A limit of `index.mapping.nested_objects.limit` (10,000 by default).

If elements change often, consider **a separate index**.

## 3. Why isn't a just-written document found?

New documents sit in a buffer; **a refresh creates a new segment** that makes them searchable.

- **Don't force `refresh=true`** after every write: it creates many small segments and costly merges.
- If needed, use `refresh=wait_for` for that one request, or read just-written data from the DB.
- Large bulk loads: `refresh_interval: -1`, then turn it back on.

## Summary

- `must` is scored; `filter` isn't scored and is cached.
- Yes/no conditions go in `filter`.
- `nested` for conditions on the same array element; more expensive.
- Search is near real-time; refresh defaults to 1 second.

## Follow-up questions

- **Does a `GET` by `_id` wait for refresh?** No, it's real-time; only search is affected.
- **Easiest performance win for user search?** Split parameters into `must` (text) and `filter` (facets).
- **Trap:** "`refresh` is `flush`." Refresh makes data searchable; flush makes it durable on disk (the translog covers durability until then).
