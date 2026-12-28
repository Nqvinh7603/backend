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

Delete the key, don't update it. Write the DB, commit, then delete. However many deletes run, and in whatever order, the result is the same.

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

## 1. Why delete the key instead of updating it

Admin A changes a price from 100 to 120, and right after that admin B changes it to 130. Each one writes the DB, then `SET`s the new price in Redis. A's command is slow on the network and lands after B's. The DB holds 130, the cache holds 120, and it stays wrong until the TTL ends.

Each `SET` is still atomic; nothing guarantees which one arrives first. Switch both to `DEL` and either order just deletes the key, so the next read loads 130 from the DB.

## 2. What breaks if you delete the cache first?

The writer deletes the key while its transaction is still running. A reader comes in, finds the cache empty and reads the DB. Nothing is committed yet, so it gets the old price and puts it back in the cache. Once the writer commits, nobody deletes that key again. The gap lasts from the delete to the commit, so long transactions get caught more often.

## 3. Delete after commit with `@TransactionalEventListener`

In Spring, publish an event when the product changes and let a listener run after the commit:

```java
@TransactionalEventListener(phase = TransactionPhase.AFTER_COMMIT)
void on(ProductChanged e) { redis.delete("product:" + e.id()); }
```

A small gap remains: a reader that read the old price before the commit may store it after the delete. Deleting once more a few hundred milliseconds later (delayed double delete) clears most of these, and the TTL takes care of the rest.

## Follow-up questions

- **What if the delete fails?** Retry through a queue, or let CDC read the DB's log and delete the key.
- **When is updating the cache reasonable?** When each key has a single writer and a version to compare.
- **Trap:** Calling the delete on the last line of a `@Transactional` method. The transaction hasn't committed at that point, so a reader still has time to reload the old price.
