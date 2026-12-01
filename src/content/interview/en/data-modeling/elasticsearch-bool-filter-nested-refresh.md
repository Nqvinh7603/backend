---
title: "In Elasticsearch, how do must and filter differ, when do you use nested, and why isn't a new document searchable immediately?"
level: mid
access: pro
order: 820
subtopic: elasticsearch
tags: [elasticsearch, query, mapping]
posts: [elasticsearch-indexing-co-ban]
related: [elasticsearch-inverted-index-text-keyword, sync-database-to-elasticsearch]
quiz:
  question: "Hotel search: full-text on name, only Da Nang city and a price range. Where should the city/price conditions go?"
  options:
    - "In `must`, because only `must` forces documents to match"
    - "In `should`, so matching documents get extra score"
    - "In `filter`: must match, no scoring, and cached"
    - "In `nested`, because every filter condition needs `nested`"
  answer: 2
  why: "`filter` is as mandatory as `must` but skips scoring and is cached, ideal for yes/no conditions. `must` would compute useless scores for city and price."
---

## Short answer

`must` and `filter` both **must match**, but only `must` **contributes to the score**; `filter` is **unscored and cached**. **`nested`** is for conditions on **the same array element**; a fresh write isn't found yet because you must wait for the **refresh** (default 1 second).

```mermaid
flowchart TD
  Q["Search condition"] --> T{"Affects<br/>relevance?"}
  T -->|"yes, full-text"| M["must: scored"]
  T -->|"no, just filtering"| F["filter: cached"]
  Q -->|"object array,<br/>same element"| N["nested query"]
```

**3 points to say:**

1. **`must` scores**; **`filter`** doesn't score and is cached: yes/no conditions (city, price range, status) belong in `filter`.
2. **`nested`** when several conditions must match **the same element** of an object array; it costs more.
3. Search is **near real-time**: a document is searchable after the next **refresh**, by default every **1 second**.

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

## Follow-up questions

- **Does a `GET` by `_id` wait for refresh?** No, it's real-time; only search is affected.
- **Easiest performance win for user search?** Split parameters into `must` (text) and `filter` (facets).
- **Trap:** "`refresh` is `flush`." Refresh makes data searchable; flush makes it durable on disk (the translog covers durability until then).
