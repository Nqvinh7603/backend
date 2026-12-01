---
title: "How do you change the analyzer/mapping of a live Elasticsearch index, and choose the shard count?"
level: senior
access: pro
order: 840
subtopic: elasticsearch
tags: [elasticsearch, reindex, alias, sharding]
posts: [elasticsearch-indexing-co-ban]
related: [sync-database-to-elasticsearch, elasticsearch-inverted-index-text-keyword]
---

## Short answer

**You can't change an analyzer or field type in place**: create a new index, reindex, then **swap the alias atomically**. **The primary shard count is fixed** at creation: about **10–50 GB** per shard.

```mermaid
flowchart TD
  A["App reads/writes<br/>via alias"] --> V1["products_v1"]
  N["Create products_v2<br/>new mapping"] --> R["_reindex v1 → v2"]
  R --> S["Swap alias atomically"]
  S --> V2["App uses products_v2"]
```

**3 points to say:**

1. Changing mapping: **new index, reindex, atomic alias swap**; the app always uses an **alias** from day one.
2. **Primary shards are fixed** at index creation: about **10–50 GB** per shard, under roughly 200 million documents; small indexes use 1 primary.
3. Time-based data: **rollover**; read-heavy: add **replicas**.

## 1. How do you change a mapping with no downtime?

1. Create `products_v2` with the new mapping; alias `products` still points to `products_v1`.
2. **Reindex**: `_reindex` from v1 (fast) or reload from the DB (cleaner if v1 lacks fields).
3. Meanwhile **write to both indexes**, or replay changes since the start (CDC from a recorded offset).
4. **Check counts and search quality** with a sample query set.
5. **Switch the alias atomically**:

```json
POST _aliases
{ "actions": [
  { "remove": { "index": "products_v1", "alias": "products" } },
  { "add":    { "index": "products_v2", "alias": "products" } } ] }
```

6. Keep v1 for a while for rollback, then delete it.

## 2. Does adding a field need a reindex?

**No.** `PUT _mapping` to add the field, then `_update_by_query` if old documents need filling. Only **changing** an existing field needs a reindex.

## 3. How do you choose the shard count?

| Problem | Consequence |
|---|---|
| Too many small shards | Each query fans out widely, heap spent on metadata, cluster state bloats |
| Too few large shards | Slow recovery/relocation, can't use many nodes |

To change it later: `_split` (multiply), `_shrink` (reduce), or reindex.

## 4. What about data growing over time?

- **Logs/events**: data streams + ILM **rollover** by size (e.g. 50 GB), delete old indexes by age.
- **Growing read load**: add **replicas**, not primaries. Replicas raise read throughput and availability but multiply write cost and storage.

## Follow-up questions

- **How do you speed up a big reindex?** On the new index set `refresh_interval: -1`, `number_of_replicas: 0`, and restore them before switching the alias.
- **How do you stay in sync during the reindex?** Dual writes, or replay CDC from the starting offset.
- **Trap:** "More primary shards make queries faster." For small indexes it's usually the opposite.
