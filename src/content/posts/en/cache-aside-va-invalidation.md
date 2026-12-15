---
title: "Cache-aside, write-around and keeping the cache consistent with the database"
description: "Where caches live, how to measure them, read and write strategies, why invalidation is hard, and a three-attempt case study: update or delete the cache, in which order, which race survives, and how to close it with TTLs, retries, CDC and versions."
date: 2026-11-18
area: system-design
level: mid
access: pro
kind: concept
series: backend-advanced
tags: [cache-aside, write-around, cache-invalidation, race-condition, cdc, ttl]
---

> **Caching** series: **1. Cache-aside and invalidation** · [2. Cache failures: avalanche, breakdown, penetration](/en/posts/su-co-cache-avalanche-breakdown-penetration) · [3. Reviewing a Redis distributed lock](/en/posts/redis-distributed-lock-review)

:::summary
```mermaid
sequenceDiagram
  participant A as App
  participant C as Redis
  participant D as DB
  A->>C: GET (miss)
  A->>D: SELECT
  A->>C: SET key EX ttl
  Note over A,D: Write: commit DB, then DEL key
```

- Hit rate from 95% to 99%: latency barely changes, DB load drops **5 times**.
- The most common combo: read with **cache-aside**, write the DB then **delete** the key, with a TTL.
- Writers delete the key, they don't write the value: two writers can `SET` in the opposite order from the DB.
- Delete **after commit**, not inside `@Transactional`; deleting first leaves a gap for the whole DB write.
- DB and Redis share no transaction: `DEL` can fail, so you need retries, an outbox or CDC.

**Read on if:** you're about to put Redis in front of a table that changes, or users report "I changed it but F5 still shows the old value".
:::

::::sheet
### Measure a cache by hit rate
A cache keeps a copy for fast re-reads; it's the database's shield. **Hit rate** (share of reads served by the cache) decides DB load: `(1 − h) × reads`; 95% to 99% cuts it **fivefold**.

```mermaid
flowchart TD
  R["10,000 read req/s"] --> C["Cache: 1 ms"]
  C -- "95% hits: 500 queries/s leak" --> D[("DB: 20 ms")]
  C -- "99% hits: 100 queries/s leak" --> D
```

### Reading with cache-aside
**Cache-aside**: the app reads the cache itself; on a miss it reads the DB and stores the result with a TTL. If Redis dies, the DB still serves reads.

```mermaid
sequenceDiagram
  participant A as App
  participant C as Cache
  participant D as DB
  A->>C: GET customer:v1:42
  C-->>A: miss
  A->>D: SELECT customer 42
  D-->>A: age = 34
  A->>C: SET customer:v1:42, TTL 10 min
  Note over A,C: next read is a hit, no DB call
```

```java
String cached = readCache(key);       // 1. read cache
if (cached != null)
  return fromJson(cached);            // 2. hit
var view = store.findView(id);        // 3. miss -> DB
writeCache(key, toJson(view));        // 4. fill + TTL
return view;
```

### Writers delete, not write
Writing the new value into the cache lets two writers `SET` it **in the opposite order** to the DB. **Deleting** carries no value and is idempotent.

```mermaid
sequenceDiagram
  participant W1 as Writer 1 (age=1)
  participant S as DB and cache
  participant W2 as Writer 2 (age=2)
  W1->>S: UPDATE DB age=1
  W2->>S: UPDATE DB age=2
  W2->>S: SET cache age=2
  W1->>S: SET cache age=1
  Note over S: DB=2, cache=1, wrong until the TTL
  Note over S: swap SET for DEL: correct in any order
```

### Commit first, delete after
Delete first and readers reload the old value for the whole DB write. **Commit then delete** only goes wrong if a full write fits a sub-1 ms gap: very rare, and the TTL caps it.

```mermaid
sequenceDiagram
  participant W as Writer (age 0→1)
  participant S as DB and cache
  participant R as Reader
  W->>S: DEL cache (delete first)
  R->>S: GET cache → miss
  R->>S: SELECT DB → age=0
  R->>S: SET cache age=0
  W->>S: UPDATE DB age=1, COMMIT
  Note over S: DB=1, cache=0, stale until the TTL
```

```java
@TransactionalEventListener(
    phase = TransactionPhase.AFTER_COMMIT)
void onChanged(CustomerChanged e) { // after COMMIT
    redis.delete("customer:v1:" + e.id());
}
```

### When the delete fails
The DB and Redis **share no transaction**: `UPDATE` succeeds, `DEL` fails, and the cache stays stale until the TTL. You need retries.

```mermaid
flowchart TD
  F["UPDATE done, DEL failed"] --> Q1{"Many services, many write paths?"}
  Q1 -- "yes" --> CDC["CDC: Debezium reads binlog/WAL"]
  Q1 -- "no" --> Q2{"Already run an outbox?"}
  Q2 -- "yes" --> O["Outbox: same transaction as UPDATE"]
  Q2 -- "no" --> RT["Retry with backoff + TTL"]
  CDC --> DEL["DEL customer:v1:42 until it works"]
  O --> DEL
  RT --> DEL
```

### Remember
- Default combo: cache-aside reads, write-around writes, plus a TTL.
- Write-back only for counters and likes; never balances or orders.
- Double delete only narrows the window, never closes it.
- Approving a withdrawal from a balance: never decide from cache.
### Interview points
- Update or delete the key? → Delete: idempotent, no race between writers.
- Delete before or after the DB write? → After commit, with a moderate TTL.
- The cache delete fails? → Retry, outbox or CDC, always with a TTL.
### Common mistakes
- Deleting inside `@Transactional`: really a delete before commit.
- Filling the cache from a lagging replica, reloading old data despite correct order.
- Setting keys without a TTL: one failed delete stays wrong forever.
::::

::::lab
**Task:** Add a Redis cache-aside to MiniWallet's `GET /accounts/{id}/balance` (Phase 2), watch it return a stale balance after a transfer, then fix it by deleting the key after commit.

**Write yourself:** `BalanceQueryService`, the listener that deletes the key, the test · **Agent may help with:** the Redis dependency, Testcontainers, timeout settings.

1. Write `balanceOf(id)`: read key `balance:v1:{id}`; on a miss read the DB and `SET` with a 60-second TTL. Log HIT/MISS.
2. Call `GET /accounts/1/balance` twice: the first is a MISS, the second a HIT.
3. Transfer 100 from A (holding 1000) to B and call it again: the API still returns 1000.00 while the DB says 900.00.
4. Fix: `transfer` publishes a `BalanceChanged` event; a `@TransactionalEventListener(phase = AFTER_COMMIT)` listener deletes the keys of both accounts.
5. Repeat step 3: the API returns 900.00.

### What you should see
```text
no invalidation : before {"accountId":1,"balance":1000.00} | after transfer {"accountId":1,"balance":1000.00} | db = 900.00 | ttl = 59 s
delete after commit : before {"accountId":1,"balance":1000.00} | after transfer {"accountId":1,"balance":900.00} | db = 900.00
```

### Break it
Turn the listener into a plain `@EventListener` (it deletes inside the transaction, so before commit), add `Thread.sleep(5000)` at the end of `transfer` and call `GET` balance during the pause. The reader misses and reloads the old 1000.00 (the transfer has not committed yet): after the transfer the API still returns 1000.00, the DB says 900.00, and 56 seconds of TTL remain.

### Questions the agent asks you
- Why does the writer delete the key instead of `SET`ting the new balance?
- Which race remains with delete-after-commit, why is it rare, and what caps it?
- Would you use the cached balance to check for sufficient funds in a transfer?
::::

## 1. The problem

Redis takes the profile API from 80 ms to 5 ms. Then a customer changes their age from 33 to 34, F5 still shows 33, and it's right only ten minutes later. The question of this post: when data changes, how do you keep the cache from lying, or bound how long it lies.

## 2. Key idea

**Cache-aside**: the app reads the cache itself, and on a miss reads the DB and writes the cache with a TTL. On writes, **commit the DB first, delete the key after**. Why delete instead of update: two writers' `SET`s can reach Redis in the opposite order from the DB, while `DEL` carries no value, so any order is correct.

| Write order | Stale window | On a hot key |
| --- | --- | --- |
| Update cache then DB, or DB then update cache | until TTL when two writers race | common |
| Delete cache, then write DB | the whole DB write: a missing reader reloads the old value | almost certain |
| **Commit DB, then delete cache** | only when a reader reads the DB **before** commit and `SET`s **after** the `DEL` | rare, bounded by TTL |

### 2.1 Which strategy?

| Strategy | Use when | Don't use when |
| --- | --- | --- |
| Cache-aside + delete after commit | business data: products, profiles | decisions that need exact numbers (balance at withdrawal) |
| Write-back (write cache, flush DB in batches) | counters, views, last-seen | balances, orders |
| Local cache (Caffeine) | small, rarely changing lists: provinces, config | data changed by other users' requests |
| No cache | data that must be exactly right | |

### 2.2 What gaps remain?

- **`DEL` fails** (timeout, failover, pod killed): the cache keeps the old value until TTL. Retry, or an **outbox** (write the key to delete in the same transaction), or **CDC** (Debezium reads binlog/WAL and deletes).
- **Loading from a lagging read replica**: the right order still reloads the old value. Load from the primary on a miss.
- **The rare slow-reader race**: if you can't tolerate it, add a second delete a few hundred ms later, or version + tombstone.

## 3. In Java

```java
public Customer find(long id) {
    String key = "customer:v1:" + id;
    Customer cached = redis.get(key);                    // short timeout: works even if Redis is down
    if (cached != null) return cached;
    Customer c = repo.findById(id).orElseThrow();        // read the primary, not a replica
    redis.set(key, c, Duration.ofMinutes(10).plusSeconds(rnd.nextInt(60)));  // TTL with jitter
    return c;
}

@Transactional
public void updateAge(long id, int age) {
    repo.updateAge(id, age);
    events.publishEvent(new CustomerChanged(id));        // don't delete here: not committed yet
}

@TransactionalEventListener(phase = TransactionPhase.AFTER_COMMIT)
void evict(CustomerChanged e) {
    retry.run(() -> redis.delete("customer:v1:" + e.id()));
}
```

Other languages: Go and Node.js have no built-in commit hook; call `DEL` after a successful `tx.Commit()`, or use an outbox.

## 4. Working with AI

**Hand to AI:** writing the cache-aside layer, integration tests with Testcontainers Redis, CDC connector config.

**Check yourself in AI-written code:**

- [ ] Writers `DEL` the key; they don't `SET` the new value.
- [ ] The delete runs after commit (`AFTER_COMMIT`, `afterCommit`), not in the middle of `@Transactional`.
- [ ] Every key has a TTL, with jitter so they don't expire together.
- [ ] The Redis client has a short timeout; a Redis failure falls back to the DB, not a 500.
- [ ] The miss path reads the primary; the delete has retries or an outbox.

## 5. Exercises

### Exercise 1: Find the race in AI-written code

The code below sometimes shows an old price on the product page for hours. The AI says "the cache is cleared when the price changes". Find the cause and fix it.

```java
@Transactional
public void updatePrice(long id, BigDecimal price) {
    redis.delete("product:" + id);
    productRepository.updatePrice(id, price);
    auditService.record(id, price);   // HTTP call to another service, ~300 ms
}
// product:* keys are set without a TTL
```

::::deep[Solution 1]
Three bugs compound:

- The delete runs **before** the DB write and before commit: the stale window spans the whole transaction, including 300 ms of HTTP. Any reader that misses in that window reloads the old price.
- Keys have no TTL, so the old price lives until the next price change.
- The HTTP call inside the transaction lengthens it and holds the row lock longer.

Fix: write the DB, publish an event, delete at `AFTER_COMMIT` with retries; TTL on every key; move the audit out of the transaction (or through an outbox).
::::

### Exercise 2: Choose a strategy per data type

A marketplace has (a) the list of provinces, (b) product details (price changes a few times a day), (c) product view counts, (d) wallet balances. Choose a strategy and TTL.

::::deep[Solution 2]
| Data | Strategy | TTL |
| --- | --- | --- |
| Provinces | local cache, loaded at startup | a few hours |
| Product details | cache-aside + delete after commit, CDC if many write paths | 5–15 minutes, with jitter |
| View counts | write-back: `INCR` in Redis, a job flushes to the DB every minute | none |
| Wallet balance | never decide from cache; display only | 0–5 seconds |
::::

## Summary

- Hit rate from 95% to 99% cuts DB load 5 times.
- Writers delete the key; they don't `SET` the new value.
- Commit the DB first, delete after, with a TTL; deleting inside `@Transactional` deletes before commit.
- Loading from a lagging replica puts old values back into the cache.
- `DEL` can fail: retries, an outbox or CDC.

Further reading: [Cache incidents: avalanche, breakdown, penetration](/en/posts/su-co-cache-avalanche-breakdown-penetration).

## Useful phrases for interviews

- "We use cache-aside with write-around: the database is the source of truth, and writers delete the key after commit."
- "I'd delete rather than update the cache, because two concurrent writers can land their cache writes in the opposite order."
- "Deleting after the commit leaves a much smaller window than deleting first, and the TTL bounds the worst case."
- "There's no transaction spanning the database and Redis, so invalidation has to be retryable, ideally driven by CDC or an outbox."
- "If the cache is filled from a replica, replication lag can put the old value right back, so we load from the primary on a miss."
- "For data that must never be stale, I wouldn't make the decision from the cache at all."
- "The hit rate matters more for database load than for latency: going from 95 to 99 percent cuts the load fivefold."
- "A versioned namespace lets us invalidate a whole group of keys with a single INCR instead of scanning the keyspace."
