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
### Measure a cache by hit rate
A cache keeps a copy for fast re-reads, so the database has less to do. What still reaches the DB is `(1 − h) × reads`, where h is the hit rate, the share of reads served by the cache. Going from 95% to 99% cuts that load fivefold.

```mermaid
flowchart TD
  R["10,000 read req/s"] --> C["Cache: 1 ms"]
  C -- "95% hits: 500 queries/s leak" --> D[("DB: 20 ms")]
  C -- "99% hits: 100 queries/s leak" --> D
```

### Reading with cache-aside
The app reads the cache itself; on a miss it reads the DB and stores the result with a TTL. If Redis dies, the DB still serves reads.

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
Writing the new value into the cache lets two writers `SET` it in the opposite order to the DB. A delete carries no value, and deleting twice is the same as once.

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
Delete first and readers reload the old value for the whole DB write. Commit then delete only goes wrong if a full write fits a sub-1 ms gap, which is very rare, and the TTL caps it.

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
The DB and Redis share no transaction, so if `UPDATE` succeeds and `DEL` fails, the cache stays stale until the TTL. You need retries.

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

The customer profile API takes 80 ms. You put Redis in front of it and it takes 5 ms. Then a customer changes their age from 33 to 34, presses F5, and still sees 33. Ten minutes later F5 shows the right number, although nobody has changed anything since.

## Where the 33 lives

The app reads with cache-aside: it asks Redis first and returns the value if it is there. If it isn't (a cache miss), it reads the database, stores the result in Redis with a time to live (TTL) of ten minutes, and returns it. When the customer changes their age, the code writes only to the database. The 33 in Redis sits there until it expires.

So a write has to touch the cache as well. The last line in the picture is the missing piece:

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

It is one line, but what you do to the key, and when, is easy to get wrong.

## Delete the key, don't write the new value

The first idea is usually to `SET` 34 in Redis right away. With one person editing, that works. With two requests it can go wrong: the first writes 34, the second writes 35, and the database holds 35. But the first request's `SET` reaches Redis last, so the cache holds 34 until the TTL runs out.

`DEL` carries no value. Whichever order two deletes arrive in, the key ends up empty, and the next read fetches the right number from the database.

## Commit first, then delete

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

`redis` here is a thin wrapper you write yourself, which swallows errors when reading and filling the cache. Give it a short timeout: the Lettuce client waits up to 60 seconds by default, so if Redis hangs, your API hangs with it even though the database is healthy.

One more thing: if you publish the event while no transaction is running, the listener is skipped without a word, so forgetting `@Transactional` on `updateAge` brings the F5 bug back. Keep the retries to two or three, because the user is waiting for the response.

## The gaps that remain

With the right order there is still one very narrow gap. A read misses, reads 33 just before you commit, gets held up, and stores 33 in Redis after your `DEL`. It is rare, and the TTL limits it to ten minutes. If the data can't tolerate that, delete once more a few hundred milliseconds later, or store a version with the value so that an old copy can't overwrite a newer one.

Reading from a replica makes the gap much wider. If the replica is one second behind, a read after the delete still fetches the old value and puts it in the cache. On a miss, read from the primary.

Then there is the `DEL` that never arrives: the network drops, Redis is failing over, the pod is killed right after the commit. For a single-service app, retries plus a TTL are enough to start with. If you already have an outbox table, write the key to delete there in the same transaction as the `UPDATE`, so it survives a dead pod. When several services write to the same table, use CDC, for example Debezium reading the database's log and deleting the keys, so you don't have to fix every place that writes.

## Which data suits this

Cache-aside suits things that are read a lot, changed rarely, and harmless if wrong for a few minutes: products, profiles, articles. To see whether it is helping, look at the hit rate, the share of reads served by the cache. At 10,000 reads per second, a 95% hit rate lets 500 queries through to the database, and 99% lets through only 100.

A small list that almost never changes, such as provinces, can live in the app's own memory with Caffeine. View counts can be added up in Redis and written to the database at intervals, if you accept losing a few when Redis dies. For the balance when approving a withdrawal, read the database directly.

Once the cache is correct, the next worry is what happens when it fails or expires all at once. That is in [Cache failures](https://steelreed.com/en/posts/su-co-cache-avalanche-breakdown-penetration/).

## Exercises

### Exercise 1: Find the race in AI-written code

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

### Exercise 2: Choose a strategy per data type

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
