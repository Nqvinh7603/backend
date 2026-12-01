---
title: "How do you keep the cache consistent with the DB when cache deletes fail or readers race with writers?"
level: senior
access: pro
order: 340
subtopic: cache-failures
tags: [consistency, invalidation, cdc]
posts: [cache-aside-va-invalidation]
related: [cache-invalidation-delete-vs-update, cache-aside-pattern, multi-level-cache-local-redis]
quiz:
  question: "A service writes the DB, commits, then calls `DEL` on the key, but Redis times out and the delete is lost. What makes sure the key is eventually deleted?"
  options:
    - "Wrap the DB write and the `DEL` in one `@Transactional` so they roll back together"
    - "Remove the TTL so the key only changes on an explicit delete"
    - "Switch to deleting the cache first, then writing the DB"
    - "Send the delete through an outbox or CDC with retry, keeping TTL as a safety net"
  answer: 3
  why: "Redis is not part of the DB transaction, so `@Transactional` cannot roll back or retry the `DEL`. Outbox/CDC moves invalidation out of the request and retries until done; TTL cleans up anything still missed."
---

## Short answer

There is no **strong consistency** between cache and DB without paying a big price, so the goal is **bounded eventual consistency**: delete keys through an **outbox or CDC** with retries, and always keep a **TTL** as the safety net.

```mermaid
flowchart TD
  W["Write DB + commit"] --> O["Outbox or binlog"]
  O --> D["Worker or Debezium"]
  D -->|"DEL key, with retry"| C["Redis"]
  C -->|"missed one"| T["TTL expiry cleans up"]
```

**3 points to say:**

1. Take invalidation out of the request path: an **outbox** or **CDC** (Debezium reading the binlog) deletes keys **with retries**; **TTL** is always the safety net.
2. Stale data after a delete: suspect a **lagging read replica** first, then local caches, then deleting the wrong key.
3. The **slow reader** race sets an old value back after the writer deleted it: block it with a **version** or a **lease**.

## 1. What if deleting from the cache fails?

The DB write succeeds and `DEL` fails (Redis timeout, pod dies): the stale value lives until the TTL.

| Level | How | Verdict |
|---|---|---|
| 1 | Retry in place | Not enough; the process may die |
| 2 | An invalidation event in an **outbox** in the same transaction, a worker deletes with retries | Durable |
| 3 | **CDC**: Debezium reads binlog/WAL → Kafka → consumer deletes the key | Catches every write path, manual scripts included |

## 2. Deleted after commit, yet stale data persists?

Suspects in order:

1. **The reader used a lagging read replica** and reloaded the old value (very common).
2. **Local caches** (Caffeine) in each pod weren't invalidated.
3. **The wrong key was deleted** (format mismatch, missing tenant prefix).
4. **Another flow** is updating the cache with old data.
5. **A CDN/HTTP cache** in front.

## 3. How does the "slow reader" race happen?

The reader reads the DB (v1) → the writer commits v2 and deletes the key → the reader sets v1. The cache holds v1 until the TTL.

- **Version**: store a `version`/`updated_at` and set via Lua **only if the version is newer**.
- **Lease** (Facebook's Memcache style): on a miss the cache issues a lease token; a delete invalidates it, so a set with an old lease is rejected.
- **Delayed double delete**: delete again after longer than a DB read takes. Simple, but only lowers the odds.

## Follow-up questions

- **What do you ask before designing?** How stale is acceptable: a product price for 5 seconds is not an account balance.
- **Read-after-write for the writer themselves?** Read straight from the primary for that user; periodically sample cache vs DB to know the real mismatch rate.
- **Trap:** "Deleting the cache and writing the DB inside one `@Transactional` is atomic." Redis isn't part of the DB transaction.

::::deep[The complete update procedure, step by step]
**Write path** (cache-aside):

1. Write the DB in a transaction and, **in the same transaction**, an outbox row `ProductChanged(id, version)`; or let CDC read the binlog/WAL.
2. **After commit**, delete the key once right away (fast, shrinks the stale window). In Spring: `@TransactionalEventListener(phase = AFTER_COMMIT)`.
3. The outbox/CDC worker deletes the key again **with retries**: the safety net when step 2 fails or the pod dies.
4. To fully block "slow readers": instead of `DEL`, write a **tombstone** carrying the new `version`, with a short TTL.

**Read path**: on a miss, read the **primary** (not a lagging replica), then set **conditionally on version** with Lua:

```lua
-- KEYS[1]=key  ARGV[1]=version  ARGV[2]=value  ARGV[3]=ttl seconds
local cur = redis.call('HGET', KEYS[1], 'v')
if cur and tonumber(cur) >= tonumber(ARGV[1]) then return 0 end  -- a newer copy or tombstone exists
redis.call('HSET', KEYS[1], 'v', ARGV[1], 'd', ARGV[2])
redis.call('EXPIRE', KEYS[1], ARGV[3])
return 1
```

A reader that finds a tombstone (`v` without `d`) treats it as a miss. A slow reader carrying an old version meets the newer tombstone and is refused, so the window for overwriting with stale data is gone. The price is much more complexity; do it only for data where a few seconds of staleness really hurts (prices, permissions), otherwise TTL + delete-after-commit + CDC is enough.
::::
