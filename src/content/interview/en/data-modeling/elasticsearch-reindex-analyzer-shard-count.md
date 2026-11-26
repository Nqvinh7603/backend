---
title: "How do you change the analyzer/mapping of a live Elasticsearch index, and choose the shard count?"
level: senior
access: pro
order: 1300
tags: [elasticsearch, reindex, alias, sharding]
posts: [elasticsearch-indexing-co-ban]
related: [sync-database-to-elasticsearch, elasticsearch-inverted-index-text-keyword]
---

## Short answer

You cannot change an analyzer or field type in place: create a new index version with the new mapping, reindex, then switch an alias atomically; the application always reads and writes through the alias. The number of primary shards is fixed at creation, so size it by expected volume: roughly 10–50 GB and under ~200 million documents per shard; small indices use 1 primary shard. Time-growing data uses data streams/rollover; for more read load add replicas, not primaries.

## Deep dive

### Zero-downtime mapping change

1. Create `products_v2` with the new mapping; the `products` alias still points to `products_v1`.
2. Reindex: `_reindex` from v1 (fast) or reload from the DB (cleaner if v1 lacks fields).
3. Meanwhile, the sync pipeline writes to both indices, or replays changes since the reindex started (CDC from a recorded offset).
4. Verify counts and search quality (a set of sample queries).
5. Switch the alias atomically:

```json
POST _aliases
{ "actions": [
  { "remove": { "index": "products_v1", "alias": "products" } },
  { "add":    { "index": "products_v2", "alias": "products" } } ] }
```

6. Keep v1 for a while for rollback, then delete it.

Adding a new field (without changing existing ones) needs no reindex: `PUT _mapping`, then `_update_by_query` if you need to backfill.

### Shard count

- Too many small shards: every query fans out to many shards, metadata eats heap, cluster state bloats.
- Too few large shards: slow recovery/relocation, cannot use many nodes.
- Changing after creation: `_split` (multiply), `_shrink` (reduce), or reindex.
- Logs/events: time-based indices or a data stream + ILM rollover by size (e.g. 50 GB), deleting old indices by age.

## Tips & follow-ups

- Senior point: create the alias on day one, even with no plans to change the mapping.
- During a big reindex: `refresh_interval: -1` and `number_of_replicas: 0` on the new index, restored before switching the alias.
- Replicas increase read throughput and availability, but multiply write cost and storage.
- **Common misconception:** more primary shards make queries faster — for small indices it is usually the opposite.
