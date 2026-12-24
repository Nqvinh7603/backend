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

**You can't change an analyzer or field type in place**: create a new index, reindex, then **swap the alias in one step**. **The primary shard count is fixed** at creation; aim for about **10–50 GB** per shard.

```mermaid
flowchart TD
  A["App reads/writes<br/>via alias"] --> V1["products_v1"]
  N["Create products_v2<br/>new mapping"] --> R["_reindex v1 → v2"]
  R --> S["Swap alias atomically"]
  S --> V2["App uses products_v2"]
```

**3 points to say:**

1. The app always uses an alias.
2. New index, reindex, swap alias.
3. 10–50 GB per shard.

## 1. How do you change mapping with no downtime?

Like moving a shop to new premises: move the stock first, then change the signpost, and customers never see a closed door.
1. Create `products_v2` with the new mapping; alias `products` still points to v1.
2. `_reindex` from v1, or reload from the DB; meanwhile write to both.
3. Check counts and search quality with a set of sample queries.
4. Swap the alias in one call:

```json
POST _aliases
{ "actions": [
  { "remove": { "index": "products_v1", "alias": "products" } },
  { "add":    { "index": "products_v2", "alias": "products" } } ] }
```

Keep v1 for a while so you can roll back.

## 2. How do you choose the shard count?

- **Too many small shards**: each query asks many shards and wastes cluster memory.
- **Too few large shards**: slow recovery and relocation.
- A small index: 1 primary. For heavy reads add **replicas**, not primaries.

## 3. What about data that grows over time?

Logs and events use **rollover**: at about 50 GB switch to a new index, and delete old ones by age.

## Follow-up questions

- **Does adding a field need a reindex?** No, `PUT _mapping` adds it; only **changing** an existing field needs a reindex.
- **Speeding up a big reindex?** Turn off refresh and replicas on the new index, re-enable before the swap.
- **Trap:** "More primary shards make queries faster." For small indexes it's often the opposite.
