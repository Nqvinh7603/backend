---
title: "Cache-aside: you changed the data and the page still shows the old value"
description: "Putting Redis in front of the database makes the API fast, and then a customer edits their profile, presses F5 and still sees the old value. This post goes from that bug to a safe way of writing, which is commit first and delete the key after, and to the gaps that remain."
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
On a read, ask Redis first; if the value isn't there, read the database and store it with a TTL. On a write, commit to the database and only then delete the key, and don't write the new value into the cache. The delete can still fail because the database and Redis share no transaction, so retry it and always have a TTL behind it.
:::

::::sheet
### Hit rate decides the load left on the database
The **hit rate** is the share of reads served by the cache. If it is h, the database still has to serve `(1 − h) × reads`, so going from 95% to 99% cuts its load fivefold.

```mermaid
flowchart TD
  R["10,000 read req/s"] --> C["Cache: 1 ms"]
  C -- "95% hits: 500 queries/s leak" --> D[("DB: 20 ms")]
  C -- "99% hits: 100 queries/s leak" --> D
```

### Reading data with cache-aside
With **cache-aside**, the app asks the cache first; on a miss it reads the DB and stores the result with a TTL. If Redis is down, the app can still read from the DB.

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

### Delete the key on update to avoid a race condition
If two requests both `SET` the new value, their cache writes can land in the opposite order to their DB writes. `DEL` carries no value, so any order is correct.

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

### Commit to the database first, then delete the key
If you delete the key before the commit, a read in between stores the old value again. Deleting after the commit rarely goes wrong, and only until the TTL runs out.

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

### Handling a failed DEL: retry, outbox or CDC
The DB and Redis share no transaction. If `UPDATE` succeeds and `DEL` fails, the cache stays stale until the TTL runs out, so you need a way to retry.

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
- By default, read with cache-aside, write the DB then delete the key (write-around), and set a TTL.
- Write-back suits view counts, never balances or orders.
- Deleting the key twice makes the race rarer but doesn't remove it.
- To approve a withdrawal, read the balance from the database.
### Interview points
- Update or delete the key? → Delete it, because any order is correct.
- Delete before or after the DB write? → After the commit, with a TTL.
- What if the delete fails? → Retry, or use an outbox or CDC, always with a TTL.
### Common mistakes
- Deleting the key inside a `@Transactional` method, which is before the commit.
- Filling the cache from a lagging replica, which stores old data again.
- Setting no TTL, so a failed delete stays wrong until the next edit.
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

The customer profile API takes 80 ms. You put Redis in front of it and it takes 5 ms. Then a customer changes their age from 33 to 34, presses F5, and still sees 33. Ten minutes later F5 shows the right number, although nobody has changed anything since.

## Why cache-aside returns stale data after an update

The app reads with cache-aside: it asks Redis first and returns the value if it is there. If it isn't (a cache miss), it reads the database, stores the result in Redis with a time to live (TTL) of ten minutes, and returns it. When the customer changes their age, the code writes only to the database. Redis keeps the 33 until the key expires, so F5 still shows 33.

So a write has to deal with the cached key as well. The last line in the picture is the missing step:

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

It is one line of code, but there are two things to get right: what you do to the key, and when you do it.

## On an update, delete the key and don't SET the new value

The first idea is usually to `SET` 34 in Redis right away. With one person editing, that works. With two requests it can go wrong: the first writes 34, the second writes 35, and the database holds 35. But the first request's `SET` reaches Redis last, so the cache holds 34 until the TTL runs out.

`DEL` carries no value. Whichever order two deletes arrive in, the key ends up empty, and the next read fetches the right number from the database.

## Deleting the key after commit with @TransactionalEventListener

If you delete the key and then write the database, a read that slips in between finds the key empty, reads 33 and stores 33 again. On a key that many people read, nearly every edit will hit this.

Putting the delete after the `UPDATE` inside the same `@Transactional` method is still the same bug. When the delete runs, the transaction hasn't committed, so everyone else still reads 33. You have to wait for the commit:

```java
public Customer find(long id) {
    String key = "customer:v1:" + id;
    Customer cached = redis.get(key);                    // returns null on error or timeout, treated as a miss
    if (cached != null) return cached;
    Customer c = repo.findById(id).orElseThrow();        // read the primary, not a replica
    redis.set(key, c, Duration.ofMinutes(10).plusSeconds(rnd.nextInt(60)));  // random extra so keys don't expire together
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

`redis` here is a thin wrapper you write yourself, which catches errors when reading and filling the cache and treats them as a miss. Give it a short timeout: the Lettuce client waits up to 60 seconds by default, so if Redis hangs, your API hangs with it even though the database is healthy.

One more thing: if you publish the event while no transaction is running, the listener is skipped with no error or warning, so forgetting `@Transactional` on `updateAge` brings the F5 bug back. Keep the retries to two or three, because the user is waiting for the response.

## The remaining race, replica lag and failed DEL commands

With the right order there is still one rare race condition. A read misses, reads 33 just before you commit, gets held up, and stores 33 in Redis after your `DEL`. The cache is then wrong for about ten minutes at most, until the TTL runs out. If the data can't be wrong for that long, delete once more a few hundred milliseconds later, or store a version with the value so that an old copy can't overwrite a newer one.

Reading from a replica makes this much more likely. If the replica is one second behind, a read after the delete still fetches the old value and puts it in the cache. On a miss, read from the primary.

The last case is a `DEL` that never reaches Redis because the network drops, Redis is failing over, or the pod is killed right after the commit. For a single-service app, retries plus a TTL are enough to start with. If you already have an outbox table, write the key to delete there in the same transaction as the `UPDATE`, so the key still gets deleted later if the pod dies. When several services write to the same table, use CDC, for example Debezium reading the database's log and deleting the keys, so you don't have to fix every place that writes.

## Which data suits cache-aside

Cache-aside suits things that are read a lot, changed rarely, and harmless if wrong for a few minutes: products, profiles, articles. To see whether it is helping, look at the hit rate, the share of reads served by the cache. At 10,000 reads per second, a 95% hit rate lets 500 queries through to the database, and 99% lets through only 100.

A small list that almost never changes, such as provinces, can live in the app's own memory with Caffeine. View counts can be added up in Redis and written to the database at intervals, if you accept losing a few when Redis dies. For the balance when approving a withdrawal, read the database directly.

Once the cache is correct, the next worry is what happens when it fails or expires all at once. That is in [Cache failures](https://steelreed.com/en/posts/su-co-cache-avalanche-breakdown-penetration/).

## Exercises

### Exercise 1: Find the race condition in a price update

The product page sometimes shows an old price for hours. AI wrote the code below with the note "the cache is cleared when the price changes". Find the cause and fix it.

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
Three bugs add up:

- The key is deleted before the database write and before the commit. Any read that falls in that window stores the old price again.
- The 300 ms HTTP call sits inside the transaction, which stretches the window and holds the row lock longer.
- The key has no TTL, so the old price lives until the next price change.

The fix: write the database, publish an event, delete the key at `AFTER_COMMIT` with retries. Put a TTL on every key. Move the audit out of the transaction, or through an outbox.
::::

### Exercise 2: Choose a caching method and TTL per data type

A marketplace has (a) the list of provinces, (b) product details, with prices that change a few times a day, (c) product view counts, (d) wallet balances. How do you cache each one, and with what TTL?

::::deep[Solution 2]
- Provinces: cache in the app's memory, loaded at startup, TTL of a few hours.
- Product details: cache-aside, delete the key after commit, TTL of 5 to 15 minutes with a random extra. Add CDC if many places write.
- View counts: `INCR` in Redis, and a job writes them to the database every minute. No TTL.
- Wallet balance: cache for display only, 5 seconds at most. To decide on a withdrawal, read the database.
::::

## Useful phrases for interviews

- "We use cache-aside with write-around: the database is the source of truth, and writers delete the key after commit."
- "I'd delete rather than update the cache, because two concurrent writers can land their cache writes in the opposite order."
- "Deleting after the commit leaves a much smaller window than deleting first, and the TTL bounds the worst case."
- "There's no transaction spanning the database and Redis, so invalidation has to be retryable, ideally driven by CDC or an outbox."
- "If the cache is filled from a replica, replication lag can put the old value right back, so we load from the primary on a miss."
- "For data that must never be stale, I wouldn't make the decision from the cache at all."
- "The hit rate matters more for database load than for latency: going from 95 to 99 percent cuts the load fivefold."
- "A versioned namespace lets us invalidate a whole group of keys with a single INCR instead of scanning the keyspace."
