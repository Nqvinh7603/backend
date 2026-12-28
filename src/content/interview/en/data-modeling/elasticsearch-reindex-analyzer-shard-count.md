---
title: "How do you change the analyzer/mapping of a live Elasticsearch index, and choose the shard count?"
level: senior
access: max
order: 940
subtopic: elasticsearch
tags: [elasticsearch, reindex, alias, sharding]
posts: [elasticsearch-indexing-co-ban]
related: [sync-database-to-elasticsearch, elasticsearch-inverted-index-text-keyword]
quiz:
  question: "You need to change the analyzer of field `name` on a live production Elasticsearch index. How?"
  options:
    - "Call the update-mapping API; ES re-analyzes the old data itself"
    - "Create a new index with the new mapping, reindex, then swap the alias atomically"
    - "Raise the primary shard count so the new analyzer applies"
    - "Delete and recreate the index with the same name; downtime is the only way"
  answer: 1
  why: "Analyzers and field types cannot change in place because old data was indexed the old way. The app reads through an alias, so switching to the new index needs no downtime."
  wrong:
    - "ES rejects changing the analyzer of an existing field, and it never re-analyzes old documents by itself."
    - "The primary shard count is fixed when the index is created, and it only splits data; it has nothing to do with analyzers."
    - "With the app reading through an alias, you build the new index alongside and swap the alias, with no downtime."
---

## Short answer

An analyzer or field type can't be changed in place. Create a new index, reindex into it, then move the alias in one call. The primary shard count is also fixed at creation.

```mermaid
flowchart TD
  A["App reads/writes<br/>via alias"] --> V1["products_v1"]
  N["Create products_v2<br/>new mapping"] --> R["_reindex v1 → v2"]
  R --> S["Swap alias atomically"]
  S --> V2["App uses products_v2"]
```

**3 points to say:**

1. The app reads and writes through an alias.
2. New index, reindex, swap the alias.
3. About 10–50 GB per shard.

## 1. Changing an analyzer with reindex and alias

The `name` field uses the default analyzer, and now a search for "cafe" should also find "Café". Send the new analyzer with `PUT _mapping` and Elasticsearch returns a 400, because the existing documents were already split into terms the old way. You need a second index:

1. Create `products_v2` with the new mapping while the alias `products` still points to v1.
2. Have the app write to both indexes, then run `_reindex` from v1 or reload from the DB. Set `op_type: create` and `conflicts: proceed` so old copies don't overwrite fresh writes.
3. Compare document counts and try a set of sample searches.
4. Move the alias:

```json
POST _aliases
{ "actions": [
  { "remove": { "index": "products_v1", "alias": "products" } },
  { "add":    { "index": "products_v2", "alias": "products" } } ] }
```

Both actions travel in one call, so the alias is never empty. Keep v1 for a while in case you have to go back.

## 2. Choosing the shard count for 200 GB

Five primaries give 40 GB each, a comfortable size. Split it into 200 shards and every query has to ask all 200, while the cluster spends memory managing them. Put it all in one shard and copying 200 GB after a node dies takes very long.

An index of a few GB needs one primary. When reads grow, add replicas.

Logs grow every day and can't be sized up front, so use rollover: at about 50 GB, writes move to a new index, and old indexes are deleted by age.

## Follow-up questions

- **Does adding a field need a reindex?** No, `PUT _mapping` can add one. Only changing an existing field does.
- **What if a big reindex is slow?** Turn off refresh and replicas on the new index, then turn them back on before the swap.
- **Trap:** Raising the primary count because queries are slow. A small index cut into many shards is often slower, since results must be merged from more places.
