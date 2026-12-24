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
  wrong:
    - "`filter` also requires a match. In `must`, ES scores city and price for nothing and cannot cache them."
    - "`should` is optional: hotels in other cities still show up in the results, only with a lower score."
    - "`nested` is only for conditions that must match within one element of an object array. City and price are plain fields."
---

## Short answer

`must` and `filter` both **must match**, but only `must` **scores**; `filter` doesn't score and is cached. **`nested`** is for conditions that must match **the same array element**. After a write you wait for a **refresh** before it's searchable.

```mermaid
flowchart TD
  Q["Search condition"] --> T{"Affects<br/>relevance?"}
  T -->|"yes, full-text"| M["must: scored"]
  T -->|"no, just filtering"| F["filter: cached"]
  Q -->|"object array,<br/>same element"| N["nested query"]
```

**3 points to say:**

1. Yes/no conditions go in `filter`.
2. `nested` for the same array element.
3. Search lags about 1 second.

## 1. How do `must` and `filter` differ?

Like searching a rental app: "in Da Lat, under 1.5 million" is a yes/no filter; only "nice hill view" needs relevance scoring.

```json
{ "query": { "bool": {
    "must":   [ { "match": { "name": "homestay hill view" } } ],
    "filter": [ { "term":  { "city": "da-lat" } },
                { "range": { "price": { "lte": 1500000 } } } ] } } }
```

`filter` skips scoring, so it's faster and cached; putting city, price or status in `must` scores for nothing.

## 2. Why do you need `nested`?

Object arrays are **flattened** by default: `rooms.type = [double, single]`, `rooms.price = [900, 400]`. Asking "double room under 500" matches across elements, **wrong**. `nested` stores each element as its own hidden document so it's correct, at the cost of slower queries and rewriting the whole parent to change one element.

## 3. Why isn't a new write searchable yet?

The new document sits in a buffer; a **refresh** (every 1 second by default) makes it searchable.
- Don't force `refresh=true` on every write: it creates many small pieces that must be merged.
- If needed, use `refresh=wait_for` for that one request, or read back from the DB.

## Follow-up questions

- **Does `GET` by `_id` wait for refresh?** No, only search is affected.
- **Bulk loading?** Set `refresh_interval: -1`, then turn it back on.
- **Trap:** "`refresh` is `flush`." Refresh makes data searchable; flush commits it to Lucene and starts a new translog. Durability does not wait for flush: by default the translog is synced before a write is acknowledged.
