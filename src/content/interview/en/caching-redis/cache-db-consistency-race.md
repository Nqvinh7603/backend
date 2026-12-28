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

Accept that the cache can be off for a short while, but make sure it catches up: delete keys through an outbox or CDC with retries, and always set a TTL.

```mermaid
flowchart TD
  W["Write DB + commit"] --> O["Outbox or binlog"]
  O --> D["Worker or Debezium"]
  D -->|"DEL key, with retry"| C["Redis"]
  C -->|"if missed"| T["TTL cleans up"]
```

**3 points to say:**

1. Delete keys through an outbox or CDC.
2. Still seeing old data: suspect replica lag.
3. Slow reader: stop it with versions.

## 1. Delete via outbox or CDC when `DEL` fails

If `DEL product:42` times out after the commit, Redis keeps the old price until the TTL ends. `@Transactional` can't save you, because Redis isn't part of the DB transaction. Retrying on the spot isn't enough either, as the process may die midway.

With an outbox, you write an extra row, "product 42 changed", in the same transaction. A worker reads it and retries `DEL` until it succeeds. With CDC, Debezium reads the DB's log (the binlog in MySQL, the WAL in PostgreSQL) and a consumer deletes the key.

With one app writing, an outbox is enough. If several apps write, or people change data with raw SQL, use CDC and accept running Debezium too.

## 2. Four reasons the cache still holds the old price

Check in this order:

1. A lagging replica feeding old data back.
2. Local caches left in each pod.
3. The wrong key name in the delete.
4. A CDN holding the old copy.

## 3. Use versions to stop stale cache writes

The reader gets version 1 from the DB, then stalls. The writer saves version 2 and deletes the key. Then the reader `SET`s version 1, and the cache is wrong until the TTL ends.

To stop it, the writer deletes the data but leaves the latest version in a separate key with a short TTL. The reader writes through a Lua script that skips older versions.

## Follow-up questions

- **What do you ask before designing?** How stale is acceptable. A price 5 seconds behind is nothing like an account balance.
- **The person who made the change wants to see it at once?** Let that user read straight from the primary DB.
- **Trap:** Putting the `DEL` inside `@Transactional` and calling it atomic. A rollback won't restore the key, and nobody reruns a failed `DEL`.
