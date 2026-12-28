---
title: "In Elasticsearch, how do must and filter differ, when do you use nested, and why isn't a new document searchable immediately?"
level: mid
access: pro
order: 920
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

`must` and `filter` both require a match, but only `must` scores. Use `nested` when conditions have to match the same array element. A new write is searchable only after a refresh.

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

## 1. `must` scores, `filter` only filters

```json
{ "query": { "bool": {
    "must":   [ { "match": { "name": "homestay hill view" } } ],
    "filter": [ { "term":  { "city": "da-lat" } },
                { "range": { "price": { "lte": 1500000 } } } ] } } }
```

A homestay name can match well or poorly, so it goes in `must` and Elasticsearch ranks by it. City and price either pass or they don't. In `filter` they skip scoring, and the results of frequently used filters can be cached.

## 2. Using `nested` for arrays of objects

A hotel has a double at 900 and a single at 400. Object arrays are flattened by default into `rooms.type = [double, single]` and `rooms.price = [900, 400]`, which loses track of which price goes with which room. Search for a double under 500: "double" matches the first room, "under 500" matches the second, and the hotel wrongly ends up in the results.

Map `rooms` as `nested` and each room becomes its own hidden document, so both conditions must match the same room. The cost is slower queries, and changing one room rewrites the whole parent document.

## 3. Refresh: when a new document becomes searchable

A new document sits in a buffer and becomes searchable at the next refresh, every second by default. If a screen must show it right away, send `refresh=wait_for` on that one request or read back from the database. Don't put `refresh=true` on every write: it creates many small segments that then have to be merged.

## Follow-up questions

- **Does `GET` by `_id` wait for refresh?** No, only search is affected.
- **Bulk loading?** Set `refresh_interval: -1`, then turn it back on when the load is done.
- **Trap:** Mixing up `refresh` and `flush`. Refresh makes data searchable; flush commits it to Lucene and starts a new translog. Durability doesn't wait for flush, because by default the translog is synced to disk before a write is acknowledged.
