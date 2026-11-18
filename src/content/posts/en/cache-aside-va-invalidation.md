---
title: "Cache-aside, write-around and keeping the cache consistent with the database"
description: "Where caches live, how to measure them, read and write strategies, why invalidation is hard, and a three-attempt case study: update or delete the cache, in which order, which race survives, and how to close it with TTLs, retries, CDC and versions."
date: 2026-11-18
area: system-design
level: mid
kind: concept
series: backend-advanced
tags: [cache-aside, write-around, cache-invalidation, race-condition, cdc, ttl]
---

> **Caching** series: **1. Cache-aside and invalidation** · [2. Cache failures: avalanche, breakdown, penetration](/en/posts/su-co-cache-avalanche-breakdown-penetration) · [3. Reviewing a Redis distributed lock](/en/posts/redis-distributed-lock-review)

Putting Redis in front of the database can take an API from 80 ms to 5 ms, and it also brings a brand-new kind of bug: a user changes their age from 33 to 34, refreshes, still sees 33, and only sees the right value ten minutes later. This post goes from "what is a cache and where does it live" to the harder question: **when the data changes, how do we stop the cache from lying**, and if it does lie, for how long at most.

How Redis stores data, expires keys, persists, replicates and shards is explained in the [Redis series](/en/posts/redis-ben-trong-vi-sao-nhanh).

Read first: [Transactions, isolation levels and locking](/en/posts/transaction-isolation-locking), because most of this post is about race conditions between concurrent requests.

## 1. What a cache is and how to measure it

A **cache** is a hardware or software component that temporarily holds data so that later reads are faster. What sits in a cache is either a **copy** of source data (a `customer` row) or the **result of an earlier computation** (today's order total, a search results page). A common way to put it: *the cache is the database's shield*. Databases are expensive and hard to scale out; the cache absorbs most of the reads.

A cache is always a trade-off: **performance vs cost** and **performance vs consistency**.

A cache only pays for itself on **hot data**: a small slice of the data that gets most of the reads (the 80/20 rule). The **hit rate** is the single most important metric. With hit rate `h`:

```
average latency ≈ t_cache + (1 − h) × t_db
database load   = (1 − h) × total reads
```

With `t_cache = 1 ms`, `t_db = 20 ms` and 10,000 req/s: a 95% hit rate gives 2 ms average latency and 500 queries/s to the database; 99% gives 1.2 ms and 100 queries/s. Latency only drops by 0.8 ms, but database load drops **fivefold**. That's why, when the hit rate falls (a deploy changes the key format, someone flushes the whole cache), the database is the first thing to die.

:::til[A cache is not a buffer]{level=junior}
A **cache** holds a copy so it can be **read many times**; losing it only makes things slower. A **buffer** is a temporary area for data **on its way** to another component, and it behaves like a queue: written once, taken out once (a log write buffer, a socket buffer, a Kafka producer batch). Losing a buffer means losing data.
:::

## 2. Where caches live

```mermaid
flowchart LR
  C[Client<br/>caches responses] --> CDN[CDN<br/>html, js, css, media]
  C --> P[Reverse proxy<br/>static files]
  CDN --> S
  P --> S[App server<br/>local cache: config,<br/>small catalogs]
  S --> R[Remote cache Redis<br/>query results, computed results,<br/>shared data]
  S --> DB[(Database<br/>buffer pool)]
  R -. miss .-> DB
```

This is half the reason invalidation is hard: the same data can sit in four layers at once, each expiring in its own way, and nobody can purge a client's HTTP cache. (MySQL dropped its *query cache* entirely in 8.0 for exactly this reason: every write to a table had to invalidate every related result under a global mutex.)

## 3. Read strategies

Before asking "how do we store the data", ask "**how is the data accessed**". There are two kinds of operations, reads and writes, so caching strategies are split along those two sides.

- **Read-through**: the app only talks to the cache; on a miss, the cache library itself calls a loader to read the database and stores the result (Caffeine's `LoadingCache`, or Spring's `@Cacheable` as seen from the app).
- **Cache-aside (read-aside)**: the app does all five steps itself. This is the most common way to use Redis.

```mermaid
sequenceDiagram
  participant A as App
  participant C as Cache
  participant D as DB
  A->>C: 1. GET key
  C-->>A: 2a. hit: return value
  A->>D: 2b. miss: SELECT
  D-->>A: 3. row
  A->>C: 4. SET key value EX ttl
  A-->>A: 5. return result
```

Cache-aside **tolerates cache failures** (Redis is down, read the database) and gives you a **flexible data model** (cache a DTO that joins three tables). The price: the logic lives in application code, and there is a **window of inconsistency** between reading the database and writing the cache (section 6).

A Spring Boot 3 implementation that handles cache errors itself, so "tolerates cache failures" is actually true:

```java
@Service
class CustomerQueryService {
    private static final Duration TTL = Duration.ofMinutes(10);
    private final StringRedisTemplate redis;
    private final CustomerStore store;
    private final ObjectMapper json;

    static String key(long id) { return "customer:v1:" + id; }

    public CustomerView get(long id) {
        String key = key(id);
        String cached = readCache(key);                       // 1. read the cache
        if (cached != null) return fromJson(cached);          // 2. hit
        CustomerView view = store.findView(id)                // 3. miss -> database
            .orElseThrow(() -> new NoSuchElementException("customer " + id));
        writeCache(key, toJson(view));                        // 4. populate with a TTL
        return view;
    }

    private String readCache(String key) {
        try {
            return redis.opsForValue().get(key);
        } catch (DataAccessException e) {                     // Redis down or timed out: fall back to the DB
            log.warn("cache read failed for {}: {}", key, e.getMessage());
            return null;
        }
    }
    // writeCache: set(key, value, TTL) in the same kind of try/catch; toJson/fromJson use ObjectMapper
}
```

The key carries a **version** (`v1`), so changing the DTO shape only means moving to `v2`; the value is JSON rather than JDK serialization.

:::pitfall["If the cache fails we fall back to the database" is false without a short Redis client timeout]{level=mid}
Cache-aside only survives a Redis failure if the failure is **fast**. If Redis hangs (a flaky network, a failover in progress), every request waits for the command timeout before falling back; Lettuce's default is 60 seconds. With 200 Tomcat threads, a few seconds is enough to drain the pool and the whole service stalls while the database is perfectly healthy. Set `spring.data.redis.timeout` to tens or a few hundred milliseconds, keep `connect-timeout` short, and use a circuit breaker to skip the cache while Redis is failing.
:::

## 4. Write strategies

- **Write-through**: write the cache and the database synchronously; return only when both are done.
- **Write-back**: write the cache, return immediately, flush to the database later in batches.
- **Write-around**: write straight to the database, then **invalidate** the cache (often asynchronously). It decouples the cache from storage, but data that is both written and read often will keep missing.

Write-back comes from computer architecture (the CPU writes to its cache and pushes to RAM later).

:::tradeoff[Write-through, write-back or write-around]{level=mid}
- **Write-through**: when reading right after writing is common and must show the new value; you accept one extra round-trip on writes. Two concurrent writers can still race.
- **Write-back**: for data written very often where losing a little is fine (counters, likes, last-seen). Never for balances or orders.
- **Write-around + cache-aside**: a sensible default for business data, with the database as the source of truth. The cost: you own invalidation and accept milliseconds to seconds of stale data.
:::

## 5. The common problem: inconsistency and invalidation

Every strategy above shares one problem: **the cache says Age=26 while the database already says 27**. The cure is **cache invalidation**: removing data that is no longer valid. Four kinds:

- **Time-based**: a TTL, expiring on its own.
- **Command-based**: after a write, the app updates or deletes the key.
- **Event-based**: listen for change events (application events, CDC) and delete.
- **Group-based**: drop a whole group of keys by tag or prefix.

Why it's hard: **timing** (how long should the TTL be?), **concurrency** (races), **data relationships** (one `product` lives in its detail key, in listing pages, in search results), **caches everywhere**, and **root causes that are hard to find** (the bug depends on exact timing and then heals itself when the TTL runs out).

:::pitfall[Group invalidation with `KEYS prefix*` freezes Redis]{level=mid}
`KEYS` walks the whole keyspace in one command on Redis's single command thread, so with a few million keys every other client is blocked for hundreds of milliseconds or more. Use `SCAN` in batches, a Set holding the group's keys (a tag set), or a **versioned namespace**: keys look like `shop:7:v{n}:page:3`, and "deleting" the whole group is just `INCR shop:7:ver`; nobody reads the old keys any more and they expire on their own.
:::

## 6. Case study: three attempts at fixing inconsistency

Setup: the read side is settled as **cache-aside**. The write side is **write-around with command-based invalidation**, which has two options: **update** (write the new value into the cache) or **delete** (remove the key). I wrote a small program that replays each interleaving against a `HashMap` "database" and a `HashMap` "cache" to check every conclusion below; each diagram matches the program's output.

### Attempt 1: update the cache, before or after the database?

```mermaid
sequenceDiagram
  participant W1 as Request 1 (age=1)
  participant C as Cache
  participant D as DB
  participant W2 as Request 2 (age=2)
  Note over W1,W2: Update cache first
  W1->>C: SET age=1
  W2->>C: SET age=2
  W2->>D: UPDATE age=2
  W1->>D: UPDATE age=1
  Note over C,D: cache=2, DB=1 → the DB is wrong
  Note over W1,W2: Update cache later
  W1->>D: UPDATE age=1
  W2->>D: UPDATE age=2
  W2->>C: SET age=2
  W1->>C: SET age=1
  Note over C,D: DB=2, cache=1 → the cache is wrong until the TTL
```

Whether you update the cache first or later, there is an interleaving that breaks it.

:::pitfall[Writing the new value into the cache after the database write still diverges with two writers]{level=mid}
"Write the database, then `SET` the cache" looks safe, but A (age=1) and B (age=2) can run like this: A writes the DB, B writes the DB, B sets cache=2, A sets cache=1. The DB correctly holds 2, the cache wrongly holds 1 until the TTL. Updating the cache first flips it: the DB ends up wrong. Without a shared transaction, the order of operations across two systems isn't guaranteed; writers should delete the key, not write a value.
:::

### Attempt 2: delete the cache

Two writers each write the database and then delete the key, in any order: the database keeps the last write (it serializes the two `UPDATE`s with a row lock), the cache is empty, and the next read loads the right value. **A delete is idempotent and carries no value**, so swapping two deletes is harmless. Among writers, delete is already safe.

But cache-aside also has **readers**, and readers write to the cache too (step 4). Attempt 3 looks at writer-vs-reader races with the combination called **RA + DWA**: Read-Aside + Delete-Write-Around.

### Attempt 3: RA + DWA, a writer against a reader

**Delete the cache first, then update the database:**

```mermaid
sequenceDiagram
  participant W as Writer (age 0→1)
  participant C as Cache
  participant D as DB
  participant R as Reader
  W->>C: DEL age
  R->>C: GET age (miss)
  R->>D: SELECT age → 0
  R->>C: SET age=0
  W->>D: UPDATE age=1
  Note over C,D: cache=0 (stale), DB=1 — stale until the TTL
```

The window is **wide**: the whole `UPDATE` plus the transaction around it.

**Update the database first, then delete the cache:**

```mermaid
sequenceDiagram
  participant R as Reader
  participant D as DB
  participant C as Cache
  participant W as Writer (age 0→1)
  R->>C: GET age (miss)
  R->>D: SELECT age → 0
  W->>D: UPDATE age=1 (commit)
  W->>C: DEL age
  R->>C: SET age=0
  Note over D,C: DB=1, cache=0 — still inconsistent
```

Still inconsistent, but it needs **everything to line up at once**: the key isn't cached; the reader reads the database before the writer commits; and the writer finishes the `UPDATE`, the commit and the `DEL` **inside** the gap between the reader's database read and its `SET`. That gap is a single Redis round-trip (under 1 ms), while a committed database write (with an fsync of the redo log or WAL) usually takes much longer. The odds are very low.

### The answer

**Update the database first, delete the cache afterwards**, plus a **reasonably short TTL** as a safety net in case that rare race happens or a delete fails. This is the most popular combination: cache-aside + write-around (delete).

:::tradeoff[Delete the cache before or after the database write]{level=mid}
- **Delete first, write the DB second**: the window is the whole database write (tens of ms); any reader that misses in that window loads the old value and keeps it until the TTL. Almost certain to happen on a hot key.
- **Commit the DB first, delete second**: only breaks if a complete database write fits in the sub-millisecond gap between a reader's DB read and its `SET`. Rare, and bounded by the TTL.
- Choose commit first, delete second, with a TTL. If the data can't tolerate even that rare window, add a double delete, versions or leases (section 7), or don't cache it.
:::

:::pitfall[Deleting the cache inside `@Transactional` deletes it before the commit]{level=mid}
`repo.save(c); redis.delete(key);` inside a `@Transactional` method looks like "write the DB, then delete", but the `UPDATE` isn't committed when `delete` runs. A reader that misses right afterwards reads the old (committed) value and repopulates the cache: exactly the "delete first" scenario, with a window as long as the rest of the transaction. The delete must run **after commit**: `@TransactionalEventListener(phase = AFTER_COMMIT)`, `TransactionSynchronization.afterCommit`, or a transaction-aware cache manager (`RedisCacheManager.builder(f).transactionAware()`, which defers `put`/`evict` until after commit) if you use `@CacheEvict`.
:::

Doing it in the right order with Spring: the write side publishes an event, and the delete runs after commit.

```java
@Transactional
public void changeAge(long id, int age) {
    store.updateAge(id, age);
    events.publishEvent(new CustomerChanged(id));         // delivered only after COMMIT
}

@TransactionalEventListener(phase = TransactionPhase.AFTER_COMMIT)
void onChanged(CustomerChanged event) {
    String key = CustomerQueryService.key(event.id());
    try {
        redis.delete(key);
    } catch (DataAccessException e) {
        retryQueue.enqueue(key);                          // retried asynchronously with backoff
    }
}
```

:::pitfall[Loading from a replica on a miss can bring the old value back even with the right order]{level=senior}
If readers fill the cache from a **read replica**, "commit on the primary, then delete" is no longer enough: the writer commits and deletes the key, a reader misses right after, but the replica is 200 ms behind and returns the old value, which the reader caches until the TTL. This isn't rare any more; it happens whenever replication lag is longer than the gap between two requests. Fixes: fill the cache from the primary, a double delete with a delay longer than the lag, or CDC-driven invalidation that reads from that same replica.
:::

## 7. Beyond the slides: closing the remaining gap

**Delayed double delete.** The writer deletes right after commit, then **deletes again after a delay** longer than one database read plus replication lag (a few hundred ms to a few seconds). The second delete cleans up whatever old value a slow reader just put back. Run the second delete through a delay queue or job, never `Thread.sleep` in the request. It narrows the window; it doesn't remove it.

**Versions and tombstones.** Each row has a `version` column that increments on every write. Instead of `DEL`, the writer leaves a short-lived tombstone saying "invalidated at version N"; a reader may only populate if the version it read from the database is **not older**. The check and the write must be atomic, so use Lua:

```lua
-- populate: KEYS[1]=key ARGV[1]=version ARGV[2]=payload ARGV[3]=ttlMs
local cur = redis.call('HGET', KEYS[1], 'v')
if cur and tonumber(cur) > tonumber(ARGV[1]) then return 0 end
if cur and tonumber(cur) == tonumber(ARGV[1]) and redis.call('HEXISTS', KEYS[1], 'data') == 1 then return 0 end
redis.call('HSET', KEYS[1], 'v', ARGV[1], 'data', ARGV[2])
redis.call('PEXPIRE', KEYS[1], ARGV[3])
return 1
-- invalidate (newVersion): if the stored version is lower, DEL the key, HSET v=newVersion, short PEXPIRE
```

Run against Redis 7, with a slow reader holding version 7 and a writer bumping it to 8:

```
writer invalidate(v8) -> 1
stale reader populate(v7) -> 0 (0 = rejected)
fresh reader populate(v8) -> 1 {v=8, data={"age":34}}
```

**Leases.** In the "Scaling Memcache at Facebook" paper, a miss hands the client a **lease token**; the client may only `SET` with that token, and a `DELETE` on the key in the meantime invalidates the token, so the late set is rejected. Leases also rate-limit how often a token is issued per key, which stops the thundering herd when a hot key expires ([post 2](/en/posts/su-co-cache-avalanche-breakdown-penetration)). Redis has no built-in leases; tombstones plus versions are the closest imitation.

:::tradeoff[Short TTL, double delete, versions or leases]{level=senior}
- **Short TTL only**: simplest, bounds how long data can be wrong; enough for most display data.
- **Delayed double delete**: adds a delay queue, covers slow readers and replication lag if the delay is long enough; not absolute.
- **Version + tombstone (Lua)**: deterministically rejects old values; needs a version column, and every cache fill must go through the script.
- **Leases**: solve both stale sets and the thundering herd, but need cache-server support or your own implementation.
- For data that must never be stale (a balance used to approve a withdrawal), don't read it from the cache when making the decision.
:::

## 8. Problem 01: no atomicity between the database and the cache

Context: customer X changes their age from 33 to 34 and complains that "it takes a while to show up". The system uses cache-aside + write-around (delete), in the right order.

Cause: the `UPDATE` succeeded but the Redis `DEL` **failed** (a timeout, a Redis failover, the pod killed halfway). The database and the cache share no transaction, so the old profile stays cached until the TTL.

Fixes:

1. **Retry** the delete (synchronously with backoff, or through a queue).
2. **Outbox**: write a `cache_invalidation(key)` row in the same transaction as the `UPDATE`; a job reads the outbox and deletes the keys.
3. **Subscribe to the binlog/WAL (CDC)**: Debezium, Canal or your own consumer reads the change log and deletes the matching keys, including changes made by scripts or by an admin editing rows by hand.

```mermaid
flowchart LR
  App[App] -->|UPDATE customer| DB[(DB)]
  DB -->|binlog / WAL| CDC[CDC connector<br/>Debezium]
  CDC -->|change event| K[[Kafka topic]]
  K --> Inv[Invalidator]
  Inv -->|DEL customer:v1:42<br/>retry until it works| R[(Redis)]
  App -->|cache-aside read| R
```

:::tradeoff[In-app retry, outbox or CDC to guarantee invalidation]{level=senior}
- **In-app retry**: no new infrastructure, but lost if the process dies between the commit and the delete, and every write path must remember to delete.
- **Outbox**: atomic with the transaction, only needs a table and a job; still depends on every write path writing to the outbox.
- **CDC**: catches **every** change, even outside the app, at least once, in log order. The cost: running Debezium/Kafka, a few hundred ms of extra lag, and mapping table changes to derived keys.
- Choose retry + TTL for ordinary data; outbox if you already have one for other events; CDC when several services or write paths touch cached data.
:::

:::pitfall[A forgotten PostgreSQL replication slot fills the disk]{level=senior}
CDC on PostgreSQL reads the WAL through a **logical replication slot** (`wal_level = logical`, the `pgoutput` plugin). The slot retains all WAL the consumer hasn't confirmed; if the connector stops for a few days (or is deleted while the slot isn't), WAL piles up until the primary's disk is full. Monitor `pg_replication_slots` and set `max_slot_wal_keep_size` (PG 13+). MySQL has no slots: binlogs are purged after `binlog_expire_logs_seconds`, so the opposite risk applies: a connector that's down longer than the retention must re-snapshot. MySQL also needs `binlog_format = ROW`.
:::

## Exercises

### Exercise 1: pick a strategy per kind of data

Task (paraphrased): an e-commerce site has (a) the list of provinces, (b) product details (prices change a few times a day), (c) product view counts, (d) wallet balances. Choose a strategy and a TTL for each.

| Data | Strategy | TTL |
| --- | --- | --- |
| Provinces | local cache (Caffeine), loaded at startup | a few hours |
| Product details | cache-aside + delete after commit, CDC if there are many write paths | 5–15 minutes, with jitter |
| View counts | write-back: `INCR` in Redis, a job flushes to the DB every minute | none |
| Wallet balance | never decide from the cache; display only, with a very short TTL | 0–5 seconds |

### Exercise 2: find the race

Task (paraphrased): the code below sometimes makes a product page show an old price for hours. Find the cause and fix it.

```java
@Transactional
public void updatePrice(long id, BigDecimal price) {
    redis.delete("product:" + id);
    productRepository.updatePrice(id, price);
    auditService.record(id, price);   // HTTP call to another service, ~300 ms
}
// product:* keys are set without a TTL
```

Solution: three bugs compound each other. It deletes **before** the database write, and before the commit too, so the inconsistency window spans the whole transaction, including a 300 ms HTTP call; any reader that misses in that window caches the old price. The keys have no TTL, so the old price lives until the next price change. Fix: write the DB, publish an event, delete in `AFTER_COMMIT` with retries, put a TTL on every key, and move the audit call out of the transaction (or through an outbox).

## Interview questions

### Junior

:::interview[How does cache-aside work?]{level=junior}
The app reads the cache first. On a hit it returns the value. On a miss it reads the database, writes the result into the cache with a TTL and returns it. The write side is usually write-around: write the database, then delete the key. Pros: if Redis is down you can still read the database, and the cache can hold a different shape than the table. Cons: the logic lives in the app and there's a window of stale data.
:::

:::interview[What is the cache hit rate and why does it matter?]{level=junior}
The share of reads served by the cache. Database load is `(1 − hit rate) × reads`, so going from 95% to 99% cuts database load fivefold. The hit rate is high when access is skewed (80/20). A hit rate that drops after a deploy usually means the key format changed or someone flushed the cache.
:::

### Mid

:::interview[When data changes, should you update or delete the cache key? Why?]{level=mid}
Delete. Writing the new value from the writer side races between two writers: A writes the DB, B writes the DB, B sets the cache, A sets the cache, and the cache holds A's value while the DB holds B's. A delete carries no value and is idempotent, so reordering is harmless; the next read reloads from the database. Deleting also avoids computing a value for a key nobody may read.
:::

:::interview[Write the database then delete the cache, or delete first? Why?]{level=mid}
Write (commit) the database first, delete afterwards. Deleting first lets any reader that misses during the write load the old value, a window as long as the whole write. Writing first only breaks if a complete database write fits in the tiny gap between a reader's database read and its cache set, which is rare because cache operations are much faster. Add a TTL as an upper bound. "Afterwards" means after commit, not after the UPDATE statement inside the transaction.
:::

:::interview[How do write-through, write-back and write-around differ?]{level=mid}
Write-through writes the cache and the database synchronously before returning: the cache is always fresh, writes are slower. Write-back writes the cache and returns, flushing to the database later: very fast, but data is lost if the cache dies, so it suits counters. Write-around writes the database and invalidates the cache: the cache only holds what's read, but data that's both written and read often keeps missing.
:::

### Senior

:::interview[The database write succeeded but the cache delete failed. How do you guarantee invalidation?]{level=senior}
There's no shared transaction, so make the delete retryable until it succeeds. Options by strength: in-app retry with backoff (lost if the process dies); an outbox that records the "intent to delete" in the same transaction and a job that performs it; CDC that reads the binlog/WAL and deletes keys, catching changes made outside the app too. Always keep a TTL as an upper bound. On Postgres, monitor the replication slot; on MySQL, use `binlog_format=ROW` and keep binlogs long enough.
:::

:::interview[You write the DB first and delete after commit, yet stale data lingers. What do you suspect?]{level=senior}
(1) The cache is filled from a lagging read replica. (2) The delete fails silently (an exception is caught and ignored). (3) Another cache layer: per-pod local caches, a CDN, the client's HTTP cache. (4) Derived keys weren't invalidated. (5) The key has no TTL. Check invalidation metrics, run `TTL key`, and compare the commit time with the key's last `SET`.
:::

:::interview[How do you fully close the "slow reader repopulates after the writer deleted" race?]{level=senior}
A delayed double delete (a second delete after a delay longer than a DB read plus replication lag; it narrows the window rather than removing it). Versions with tombstones in Lua, accepting a fill only if the version read from the DB isn't older than the invalidated version (deterministic, needs a version column). Leases as in Facebook's memcache, where a set is rejected if a delete happened after the lease was issued, which also stops the thundering herd. If the data must never be stale, don't use the cache for that decision.
:::

## Useful phrases for interviews

- "We use cache-aside with write-around: the database is the source of truth, and writers delete the key after commit."
- "I'd delete rather than update the cache, because two concurrent writers can land their cache writes in the opposite order."
- "Deleting after the commit leaves a much smaller window than deleting first, and the TTL bounds the worst case."
- "There's no transaction spanning the database and Redis, so invalidation has to be retryable, ideally driven by CDC or an outbox."
- "If the cache is filled from a replica, replication lag can put the old value right back, so we load from the primary on a miss."
- "For data that must never be stale, I wouldn't make the decision from the cache at all."
- "The hit rate matters more for database load than for latency: going from 95 to 99 percent cuts the load fivefold."
- "A versioned namespace lets us invalidate a whole group of keys with a single INCR instead of scanning the keyspace."

---

*Notes based on the Advanced Backend course (Ronin Engineer), rewritten in my own words.*
