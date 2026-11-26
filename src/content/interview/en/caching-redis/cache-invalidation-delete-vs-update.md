---
title: "When data changes, should you update or delete the cache key, and write the DB or delete the cache first?"
level: mid
access: free
order: 60
tags: [invalidation, consistency]
posts: [cache-aside-va-invalidation]
related: [cache-aside-pattern, cache-db-consistency-race, cache-write-strategies]
---

## Short answer

By default delete the key rather than update it, in this order: write the DB, commit, then delete the cache. Deleting is safer because two concurrent writers updating the cache can land out of order, while after a delete the next read always loads the latest value from the DB. Deleting the cache before writing the DB opens a window for a reader to reload the old value.

## Deep dive

### Why not update the cache

Writer A writes 1 to the DB, writer B writes 2. If the cache sets land in reverse order (B sets 2, then A sets 1), the cache holds 1 while the DB holds 2, and it stays wrong until the TTL expires. Updating the cache also means recomputing the whole object (possibly a multi-table join) at every write site, which is costly and easy to forget. A delete is idempotent and order does not matter.

### Why write the DB first

If you delete the cache first: (1) the writer deletes the key, (2) a reader misses and reads the DB, still old because the writer has not committed, (3) the reader caches the old value, (4) the writer commits. The cache now holds stale data until the TTL. This window is as wide as the whole transaction, so it happens often.

Writing the DB and deleting after commit still leaves a rare race (a reader reads the old DB value just before commit but sets the cache after the delete), but the window is much narrower. The delete must happen after the real commit, for example via `@TransactionalEventListener(phase = AFTER_COMMIT)` in Spring, not inside the `@Transactional` method.

Some teams use "delayed double delete": delete right after commit, then delete again a few hundred ms later to clean up any old value a slow reader just loaded.

## Tips & follow-ups

- Always keep a TTL as the last safety net: even if invalidation breaks, stale data expires on its own.
- Follow-up: what if the delete fails? Retry through a queue, or use CDC on the binlog to drive deletes.
- Senior point: updating the cache is only reasonable with a single writer per key and a version to compare.
- **Common misconception:** deleting the cache inside `@Transactional` counts as "after the write". The transaction has not committed yet, so readers still see the old value.
