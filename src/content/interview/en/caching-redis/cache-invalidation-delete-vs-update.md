---
title: "When data changes, should you update or delete the cache key, and write the DB or delete the cache first?"
level: mid
access: free
order: 210
subtopic: cache-failures
tags: [invalidation, consistency]
posts: [cache-aside-va-invalidation]
related: [cache-aside-pattern, cache-db-consistency-race, cache-write-strategies]
---

## Short answer

By default **delete the key instead of updating it**, in this order: **write the DB, commit, then delete from the cache**. Deleting is safer because two writers updating the cache can **overwrite in the wrong order**, while after a delete the next read always loads the latest value. **Deleting before writing the DB** opens a window for a reader to reload the old value.

## 1. Why not update the cache?

| Step | DB | Cache |
|---|---|---|
| A writes DB = 1 | 1 | |
| B writes DB = 2 | 2 | |
| B sets cache = 2 | 2 | 2 |
| A sets cache = 1 (late) | 2 | **1 (wrong until TTL)** |

Updating also means **recomputing the whole object** (sometimes a multi-table join) at every write site. **Deletes are idempotent**; order doesn't matter.

## 2. Why write the DB first, then delete?

If you delete first:

1. The writer deletes the key.
2. A reader misses and reads the DB, **still the old value** (not committed yet).
3. The reader sets the old value in the cache.
4. The writer commits. The cache is wrong until the TTL.

That window is **as long as the whole transaction**, so it happens easily. Write-then-delete still has a rare race, but a far narrower window.

## 3. How do you delete "after commit" in Spring?

```java
@TransactionalEventListener(phase = TransactionPhase.AFTER_COMMIT)
void on(ProductChanged e) { redis.delete("product:" + e.id()); }
```

**Don't delete inside the `@Transactional` method**: it hasn't committed yet.

## 4. What is "delayed double delete"?

Delete right after commit, then **delete again a few hundred ms later** to clear an old value a slow reader just loaded.

## Summary

- Delete keys, don't update them.
- Write DB → commit → delete from cache.
- Use `AFTER_COMMIT`; never delete inside `@Transactional`.
- Delayed double delete clears the rare race.
- A TTL is always the final safety net.

## Follow-up questions

- **What if the delete fails?** Retry via a queue, or use CDC on the binlog to delete.
- **When is updating the cache reasonable?** When each key has **a single writer** and a version to compare.
- **Trap:** "Deleting inside `@Transactional` is after the write." The transaction hasn't committed; readers still see the old value.
