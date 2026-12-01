---
title: "When data changes, should you update or delete the cache key, and write the DB or delete the cache first?"
level: mid
access: free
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
---

## Short answer

By default **delete the key instead of updating it**, in this order: **write the DB, commit, then delete the cache**. Deleting is **idempotent**, so ordering can't go wrong; deleting the cache before the DB write lets a reader load the old value back.

```mermaid
flowchart TD
  A["Write the DB"] --> B["Commit"]
  B -->|"AFTER_COMMIT"| C["DEL key"]
  C -->|"a few hundred ms later"| D["DEL again"]
  D --> E["Next read loads fresh value"]
```

**3 points to say:**

1. **Delete, don't update**: two writers updating the cache can **arrive out of order**, leaving an old value until the TTL ends.
2. **Write DB → commit → delete**; in Spring use `@TransactionalEventListener(AFTER_COMMIT)`, never delete inside the `@Transactional` method.
3. **Delayed double delete** cleans up the rare slow-reader race; **TTL** is always the last safety net.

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

## Follow-up questions

- **What if the delete fails?** Retry via a queue, or use CDC on the binlog to delete.
- **When is updating the cache reasonable?** When each key has **a single writer** and a version to compare.
- **Trap:** "Deleting inside `@Transactional` is after the write." The transaction hasn't committed; readers still see the old value.
