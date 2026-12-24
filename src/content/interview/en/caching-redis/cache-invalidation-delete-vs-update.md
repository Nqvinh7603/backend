---
title: "When data changes, should you update or delete the cache key, and write the DB or delete the cache first?"
level: mid
access: pro
order: 310
subtopic: cache-failures
tags: [invalidation, consistency]
posts: [cache-aside-va-invalidation]
related: [cache-aside-pattern, cache-db-consistency-race, cache-write-strategies]
quiz:
  question: "Two requests update a price 100 → 120 then 120 → 130, and each `SET`s the new price into the cache after writing the DB. What is the main risk?"
  options:
    - "None, since Redis is single-threaded so `SET` is atomic"
    - "The two `SET`s can arrive out of order, leaving 120 cached until the TTL ends"
    - "Redis rejects the second `SET` because the key already exists"
    - "The DB stays locked longer while it waits for the cache write"
  answer: 1
  why: "Each `SET` is atomic, but the order between two writers is not guaranteed, so the cache can drift from the DB. Deleting the key is idempotent: any order gives the right result and the next read loads the new value."
  wrong:
    - "True, each `SET` is atomic, but that does not order the two requests. The `SET` of 120 can still land after the `SET` of 130."
    - "A plain `SET` overwrites the old value. Redis only refuses when the command adds `NX`."
    - "A `SET` to Redis takes about a millisecond. The real worry is the cache disagreeing with the DB, not lock time."
---

## Short answer

By default **delete the key instead of updating it**, in the order **write the DB, commit, then delete the cache entry**. Deleting gives the same result however many times it runs, so ordering cannot hurt you.

```mermaid
flowchart TD
  A["Write the DB"] --> B["Commit"]
  B -->|"AFTER_COMMIT"| C["DEL key"]
  C --> E["Next read loads the new value"]
```

**3 points to say:**

1. Delete the key; do not update the cache.
2. Write the DB, commit, then delete.
3. The TTL is the final safety net.

## 1. Why not update the cache?

Like two people fixing a price board: if the later fix gets pinned up first, the older board covers it again.

| Step | DB | Cache |
|---|---|---|
| A writes DB = 1 | 1 | |
| B writes DB = 2, sets cache = 2 | 2 | 2 |
| A sets cache = 1 (arrives late) | 2 | **1, wrong until the TTL** |

With a delete, any order gives the right result: the next read loads the new value.

## 2. Why write the DB first, then delete?

Delete first, and while the writer has not committed, a reader misses, reads the DB **still holding the old value** and loads it back into the cache. That error window is as long as the whole transaction.

## 3. How do you delete "after commit" in Spring?

```java
@TransactionalEventListener(phase = TransactionPhase.AFTER_COMMIT)
void on(ProductChanged e) { redis.delete("product:" + e.id()); }
```

You can delete once more a few hundred ms later (delayed double delete) to clean up an old value loaded by a slow reader.

## Follow-up questions

- **What if the delete fails?** Retry through a queue, or use CDC reading the binlog to delete.
- **When is updating the cache reasonable?** When each key has a single writer and a version to compare.
- **Trap:** "Deleting the cache inside `@Transactional` happens after the write." It has not committed yet, so readers can still see the old value.
