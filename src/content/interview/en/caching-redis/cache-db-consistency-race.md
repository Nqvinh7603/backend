---
title: "How do you keep the cache consistent with the DB when cache deletes fail or readers race with writers?"
level: senior
access: pro
order: 140
tags: [consistency, invalidation, cdc]
posts: [cache-aside-va-invalidation]
related: [cache-invalidation-delete-vs-update, cache-aside-pattern, multi-level-cache-local-redis]
---

## Short answer

You cannot get strong consistency between a cache and a DB without paying a lot, so aim for bounded eventual consistency. Take invalidation out of the request path: use an outbox or CDC (Debezium reading the binlog) to delete keys with retries, always keep a TTL as a safety net, and close the "slow reader reloads the old value" race with versions or leases.

## Deep dive

### When the cache delete fails

The DB write succeeds, then `DEL` fails (Redis timeout, pod dies), and stale data lives until the TTL. Levels of defence:

1. Retry in place: not enough, the process may die.
2. Write an invalidation event to an outbox in the same transaction; a worker reads it and deletes with retries.
3. CDC: Debezium reads the binlog/WAL into Kafka and a consumer deletes keys. Every write path (manual scripts, other services) is captured, without relying on the app remembering to delete.

### Deleting after commit, yet stale data persists

Suspects, in order: readers read from a lagging read replica and reload the old value into the cache (very common); a per-pod local cache (Caffeine) that is not invalidated; deleting the wrong key (format mismatch, missing tenant prefix); another code path updating the cache with old data; or a CDN/HTTP cache in front.

### Closing the slow-reader race

A reader reads the DB (v1), the writer commits v2 and deletes the key, the reader sets v1. Ways to stop it:

- Versions: store a `version`/`updated_at` and set via Lua only if the version is newer than what is cached.
- Leases (Facebook's Memcache approach): on a miss the cache issues a lease token; a delete invalidates the lease, so a set with an old lease is rejected.
- Delayed double delete: delete again after longer than a DB read takes; simple but only probabilistic.

## Tips & follow-ups

- Ask back: how stale is acceptable? A product price at 5 seconds is not an account balance.
- Senior point: for read-your-writes data, read straight from the primary for the user who just wrote.
- Measure: periodically sample cache vs DB to know your real divergence rate.
- **Common misconception:** putting the cache delete and DB write in the same `@Transactional` makes them atomic. Redis does not take part in the DB transaction.
