---
status: hidden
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
  wrong:
    - "`@Transactional` only manages the DB transaction. A failed `DEL` is not retried, and here the DB has already committed."
    - "Without a TTL, a lost delete leaves the old value forever, with nothing left to clean it up."
    - "Deleting first can still fail, and a reader between the delete and the DB write reloads the old value into the cache."
---

## Short answer

The goal is for the cache to **match the DB again quickly**: delete keys through an **outbox or CDC** with retries, and always keep a **TTL** as the safety net.

```mermaid
flowchart TD
  W["Write DB + commit"] --> O["Outbox or binlog"]
  O --> D["Worker or Debezium"]
  D -->|"DEL key, with retry"| C["Redis"]
  C -->|"if missed"| T["TTL cleans up"]
```

**3 points to say:**

1. Delete keys through an outbox or CDC, with retries.
2. Still seeing old data: suspect a lagging read replica.
3. A slow reader overwriting with old data: stop it with versions.

## 1. What if deleting the cache fails?

Like changing a price in the stock room but forgetting the price board at the till: customers see the old price until the board expires (TTL).

| Approach | Verdict |
|---|---|
| Retry on the spot | not enough, the process may die |
| **Outbox**: write an event in the same transaction, a worker deletes with retry | durable |
| **CDC**: Debezium reads the binlog, a consumer deletes the key | catches every write path |

Redis does **not take part** in the DB transaction, so `@Transactional` cannot cover the `DEL`.

## 2. Deleted, yet old data still shows?

Suspect in this order: a lagging read replica reloading the old value; per-pod local caches not cleared; the wrong key deleted; a CDN in front.

## 3. How does the "slow reader" race happen?

A reader reads the DB (version 1) → a writer writes version 2 and deletes the key → the reader sets version 1 into the cache. Stop it by storing a **version** and setting only when it is newer (a Lua script).

## Follow-up questions

- **What do you ask before designing?** How stale is acceptable: a product price for 5 seconds is not an account balance.
- **The writer wants to see their change at once?** Read straight from the primary DB for that user.
- **Trap:** "Deleting the cache inside the same `@Transactional` is atomic." Redis is not part of the DB transaction.
