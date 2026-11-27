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

Redis can take an API from 80 ms to 5 ms, and bring a new bug: you change your age from 33 to 34, refresh, still see 33, and see the right value ten minutes later. This post answers: **when the data changes, how do we stop the cache from lying**, or for how long at most. Read [Transactions, isolation levels and locking](/en/posts/transaction-isolation-locking) first; Redis internals are in the [Redis series](/en/posts/redis-ben-trong-vi-sao-nhanh).

:::summary
- Hit rate 95% → 99%: latency drops 0.8 ms, database load drops **fivefold**.
- Most popular combination: read **cache-aside**, write **write-around** (commit the DB, then **delete** the key), plus a TTL.
- Writers **delete** the key, never write a value: two writers can `SET` in the opposite order to the DB.
- Delete **after commit**, not inside `@Transactional`; deleting first leaves the cache wrong for the whole DB write.
- The surviving race (a slow reader restoring the old value) is very rare; close it with a TTL, double delete, version + tombstone or leases.
- The DB and Redis share no transaction: the delete can fail, so you need retries, an outbox or CDC.
- The #1 trap: filling the cache from a lagging replica brings the old value back even with the right order.

**Picture it:** the cache is a sticky note and the database is the ledger: after changing the ledger, tear up the note; don't write a new one yourself.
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
Turn the listener into a plain `@EventListener` (it deletes inside the transaction, so before commit), add `Thread.sleep(5000)` at the end of `transfer` and call `GET` balance during the pause. The reader misses and repopulates the uncommitted 1000.00: after the transfer the API still returns 1000.00, the DB says 900.00, and 56 seconds of TTL remain.

### Questions the agent asks you
- Why does the writer delete the key instead of `SET`ting the new balance?
- Which race remains with delete-after-commit, why is it rare, and what caps it?
- Would you use the cached balance to check for sufficient funds in a transfer?
::::

## 1. What a cache is and how to measure it

**Key idea:** a cache only pays off for hot data, and the main metric is the hit rate.

With hit rate `h`:

```
average latency ≈ t_cache + (1 − h) × t_db
database load   = (1 − h) × total reads
```

Example with `t_cache = 1 ms`, `t_db = 20 ms`, 10,000 req/s:

| Hit rate | Average latency | Queries/s to the DB |
| --- | --- | --- |
| 95% | 2 ms | 500 |
| 99% | 1.2 ms | 100 |

Latency barely moves, database load drops fivefold. When the hit rate falls (a new key format, a flushed cache), the database dies first.

:::til[A cache is not a buffer]{level=junior}
Losing a **cache** (a copy to **read many times**) only makes things slower; losing a **buffer** (data **on its way**) means losing data.
:::

::::deep[What a cache is for, and its price]
- *The cache is the database's shield*: databases are expensive and hard to scale out, so the cache absorbs most reads.
- The price: **performance vs cost** and **performance vs consistency**.
- Hot data is the small slice that gets most of the reads (80/20).
- A cache holds either a **copy** of source data (a `customer` row) or a **computed result** (today's order total, a search page).
- A buffer works like a queue: written once, taken out once (a log write buffer, a socket buffer, a Kafka producer batch).
::::

## 2. Where caches live

**Key idea:** the same data can sit in four layers at once, each expiring in its own way.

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

Nobody can purge a client's HTTP cache. That's half the reason invalidation is hard.

::::deep[Why MySQL dropped its query cache]
MySQL dropped its *query cache* in 8.0 for the same reason: every write to a table had to invalidate every related result under a global mutex. The four layers: client, CDN/proxy, app, Redis.
::::

## 3. Read strategies

**Key idea:** with cache-aside the app does all five steps itself; it's the most common way to use Redis.

| | Read-through | Cache-aside (read-aside) |
| --- | --- | --- |
| Who loads on a miss | The library calls a loader (Caffeine's `LoadingCache`, `@Cacheable`) | The app reads the DB and writes the cache |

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

Cache-aside **tolerates a Redis failure** (with a short timeout) and caches **any data shape** (a DTO joining three tables), but has a **window of inconsistency** between the DB read and the cache write (section 6).

::::deep[Cache-aside code with Spring Boot 3 and the Redis client timeout trap]
Read-through: the app only talks to the cache (Spring's `@Cacheable` as seen from the app). Before asking "how do we store it", ask "**how is the data accessed**": reads or writes. With cache-aside, the logic lives in the app.

Catching cache errors yourself makes "tolerates cache failures" actually true:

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
Cache-aside only survives a Redis failure if the failure is **fast**. If Redis hangs (a flaky network, a failover in progress), every request waits for the command timeout; Lettuce's default is 60 seconds. With 200 Tomcat threads, a few seconds drains the pool and the whole service stalls while the database is perfectly healthy. Set `spring.data.redis.timeout` to tens or a few hundred milliseconds, keep `connect-timeout` short, and use a circuit breaker (a fuse: after enough errors, skip Redis for a while).
:::
::::

## 4. Write strategies

**Key idea:** for business data, write-around + cache-aside is the sensible default.

:::tradeoff[Write-through, write-back or write-around]{level=mid}
| Strategy | How it writes | Fits | Cost |
| --- | --- | --- | --- |
| **Write-through** | Cache and DB together | Reads right after writes must see the new value | One extra round-trip |
| **Write-back** | Cache first, flush the DB in batches | Counters, likes, last-seen | Never for balances or orders |
| **Write-around** | DB, then invalidate the cache | Business data | You own invalidation, stale for ms to seconds |
:::

::::deep[More on write-back and write-around]
- **Write-through**: two concurrent writers can still race.
- **Write-back** fits data written very often where losing a little is fine; it returns immediately; the name comes from CPUs (write to the cache, push to RAM later).
- **Write-around**: the database is the source of truth, accept milliseconds to seconds of stale data; it decouples the cache from storage and often invalidates asynchronously; data that's both written and read often keeps missing.
::::

## 5. The common problem: inconsistency and invalidation

**Key idea:** every strategy sometimes says Age=26 while the database says 27; the cure is cache invalidation.

| Kind of invalidation | How |
| --- | --- |
| **Time-based** | A TTL, the key expires on its own |
| **Command-based** | After a write, the app updates or deletes the key |
| **Event-based** | Listen for events, CDC, then delete |
| **Group-based** | Drop a whole group of keys by tag or prefix |

Hard because of timing, races, **data relationships** and **root causes that are hard to find** (they heal after the TTL).

::::deep[Group invalidation: KEYS, SCAN, tag sets and versioned namespaces]
- Timing: how long should the TTL be? Data relationships: one `product` lives in its detail key, listing pages, search results. The bug depends on exact timing and then heals itself when the TTL runs out.
- TTL means time to live.

:::pitfall[Group invalidation with `KEYS prefix*` freezes Redis]{level=mid}
`KEYS` walks the whole keyspace in one command on Redis's single command thread; with a few million keys, every other client is blocked for hundreds of milliseconds or more. Use `SCAN` in batches, a Set holding the group's keys (a tag set), or a **versioned namespace**: keys look like `shop:7:v{n}:page:3`, and "deleting" the whole group is just `INCR shop:7:ver`; nobody reads the old keys any more and they expire on their own.
:::
::::

## 6. Case study: three attempts at fixing inconsistency

**Key idea:** writers delete rather than update; "commit the DB, then delete" only breaks in a very rare race, so that's the answer.

Writes are write-around: **update** (write the new value into the cache) or **delete** (remove the key)?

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

:::pitfall[Writing the new value into the cache after the database write still diverges with two writers]{level=mid}
Updating later leaves the cache wrong until the TTL, updating first leaves the database wrong: without a shared transaction, the order across two systems isn't guaranteed.
:::

### Attempt 2: delete the cache

Two writers, any order works: the row lock serializes the two `UPDATE`s, and **a delete carries no value**. But **readers** write to the cache too (step 4).

### Attempt 3: RA + DWA, a writer against a reader

**Delete first, then update the database:** wrong for the whole `UPDATE` and the transaction around it.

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

**Update the database first, then delete:** only breaks if the `UPDATE` + commit + `DEL` **fit between** the reader's database read and its `SET`.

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

### The answer

**Update the database first, delete the cache afterwards**, plus a **reasonably short TTL** as a safety net.

:::tradeoff[Delete the cache before or after the database write]{level=mid}
| | Delete first, write the DB second | Commit the DB first, delete second |
| --- | --- | --- |
| Window | The whole database write (tens of ms) | A reader's sub-millisecond gap |
| On a hot key | Almost certain to happen | Rare, bounded by the TTL |

If even that rare gap is unacceptable, add a double delete, versions or leases (section 7), or don't cache it.
:::

:::pitfall[Deleting the cache inside `@Transactional` deletes it before the commit]{level=mid}
`repo.save(c); redis.delete(key);` runs `delete` before the `UPDATE` is committed. Delete **after commit**: `@TransactionalEventListener(phase = AFTER_COMMIT)`, `TransactionSynchronization.afterCommit`, or `RedisCacheManager.builder(f).transactionAware()` with `@CacheEvict`.
:::

:::pitfall[Loading from a replica on a miss can bring the old value back even with the right order]{level=senior}
A **read replica** 200 ms behind returns the old value to a reader that misses right after the delete. Fixes: fill from the primary, a double delete delayed beyond the lag, or CDC reading from that same replica.
:::

::::deep[Code for deleting the cache after commit with Spring]
The write side publishes an event, and the delete runs after commit:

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
::::

::::deep[Why the "commit first" race is rare, and other details]
- Every diagram above matches a small program that replays each interleaving against a `HashMap` "database" and a `HashMap` "cache".
- A delete is idempotent (doing it twice equals doing it once); the cache is empty after it and the next read reloads. Attempt 3 is the combination **RA + DWA** (Read-Aside + Delete-Write-Around); "delete first" has a **wide** window.
- With "commit first", the writer must finish the whole `UPDATE` + commit + `DEL` inside that gap; the TTL also covers a failed delete.
- Two writers writing values: writers should delete the key.
- The "commit first, delete later" race needs three conditions: the key isn't cached, the reader reads the database before the writer commits, and the writer fits into the gap between the reader's database read and its `SET`. That gap is one Redis round-trip (under 1 ms), while a committed write (with an fsync of the redo log or WAL) takes much longer.
- A transaction-aware cache manager defers `put`/`evict` until after commit. A reader that misses during an in-transaction delete reloads the old value.
- The replica race happens whenever replication lag (how far the replica is behind) is longer than the gap between two requests; "commit on the primary, then delete" isn't enough.
::::

## 7. Closing the remaining gap

**Key idea:** a double delete only narrows the window; versions + tombstones and leases reject the old value deterministically.

:::tradeoff[Short TTL, double delete, versions or leases]{level=senior}
| Approach | What it does | Cost |
| --- | --- | --- |
| **Short TTL only** | Bounds how long data is wrong; enough for display data | Still wrong within the TTL |
| **Delayed double delete** | A second delete after a few hundred ms to a few seconds | A delay queue, not absolute |
| **Version + tombstone** | Leave a tombstone "invalidated at version N"; only fill a version that's **not older** | A `version` column, fills via Lua |
| **Leases** | A miss gets a **lease token**; `SET` needs it, `DELETE` invalidates it | Needs cache-server support |

A balance used to approve a withdrawal: don't make the decision from the cache.
:::

::::deep[Lua for version + tombstone, a test run and more on leases]
- Double delete: the delay is longer than one database read plus replication lag; run the second delete through a delay queue or job, never `Thread.sleep` in the request. It covers slow readers and replication lag if the delay is long enough.
- Versions: each row has a `version` column that increments on every write; instead of `DEL`, the writer leaves a short-lived tombstone (a "deleted" marker). This is deterministic.
- Leases come from the "Scaling Memcache at Facebook" paper: memcache hands out a token on a miss. Redis has no built-in leases; tombstones plus versions are the closest imitation. Leases solve both stale sets and the thundering herd.

The check and the write must be atomic, so use Lua:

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

Memcache leases also rate-limit how often a token is issued per key, which stops the thundering herd (a crowd of requests hitting the database at once) when a hot key expires ([post 2](/en/posts/su-co-cache-avalanche-breakdown-penetration)).
::::

## 8. Problem 01: no atomicity between the database and the cache

**Key idea:** if the `UPDATE` succeeds but the `DEL` fails, the cache keeps the old value until the TTL; the delete must be retried until it succeeds.

A customer changes their age from 33 to 34, "it takes a while to show up": the `DEL` **failed** (a timeout, a Redis failover, the pod killed).

:::tradeoff[In-app retry, outbox or CDC to guarantee invalidation]{level=senior}
| Approach | How | Gain | Cost |
| --- | --- | --- | --- |
| **Retry** | With backoff, or through a queue | No new infrastructure | Lost if the process dies before the delete |
| **Outbox** | Write `cache_invalidation(key)` in the same transaction; a job deletes | Atomic, one table and one job | Every write path must write the outbox |
| **CDC** | Debezium, Canal read the binlog/WAL and delete | Catches **every** change, even admin edits | Running Kafka, a few hundred ms of lag |

Retry + TTL for ordinary data; CDC when several services or write paths touch cached data.
:::

```mermaid
flowchart LR
  App[App] -->|UPDATE customer| DB[(DB)]
  DB -->|binlog / WAL| CDC[CDC connector<br/>Debezium]
  CDC -->|change event| K[[Kafka topic]]
  K --> Inv[Invalidator]
  Inv -->|DEL customer:v1:42<br/>retry until it works| R[(Redis)]
  App -->|cache-aside read| R
```

::::deep[Running CDC: PostgreSQL replication slots and MySQL binlogs]
- CDC is change data capture, reading the database's change log; at least once, in log order, but you must map table changes to derived keys.
- In-app retry: every write path must remember to delete; synchronously with backoff. Customer X hit this even though the system did things in the right order; a Redis failover, the pod killed halfway.
- Outbox: a job reads the outbox and deletes the keys; fits if you already have one for other events. CDC also catches changes made by scripts; your own consumer works too; running Debezium/Kafka.

:::pitfall[A forgotten PostgreSQL replication slot fills the disk]{level=senior}
CDC on PostgreSQL reads the WAL through a **logical replication slot** (`wal_level = logical`, the `pgoutput` plugin). The slot retains all WAL the consumer hasn't confirmed; if the connector stops for a few days (or is deleted while the slot isn't), WAL piles up until the primary's disk is full. Monitor `pg_replication_slots` and set `max_slot_wal_keep_size` (PG 13+). MySQL has no slots: binlogs are purged after `binlog_expire_logs_seconds`, so the opposite risk applies: a connector that's down longer than the retention must re-snapshot. MySQL also needs `binlog_format = ROW`.
:::
::::

## Exercises

### Exercise 1: pick a strategy per kind of data

Task: an e-commerce site has (a) the list of provinces, (b) product details (prices change a few times a day), (c) product view counts, (d) wallet balances. Choose a strategy and a TTL for each.

::::deep[Solution to Exercise 1]
| Data | Strategy | TTL |
| --- | --- | --- |
| Provinces | local cache (Caffeine), loaded at startup | a few hours |
| Product details | cache-aside + delete after commit, CDC if there are many write paths | 5–15 minutes, with jitter |
| View counts | write-back: `INCR` in Redis, a job flushes to the DB every minute | none |
| Wallet balance | never decide from the cache; display only, with a very short TTL | 0–5 seconds |
::::

### Exercise 2: find the race

Task: the code below sometimes makes a product page show an old price for hours. Find the cause and fix it.

```java
@Transactional
public void updatePrice(long id, BigDecimal price) {
    redis.delete("product:" + id);
    productRepository.updatePrice(id, price);
    auditService.record(id, price);   // HTTP call to another service, ~300 ms
}
// product:* keys are set without a TTL
```

::::deep[Solution to Exercise 2]
Three bugs compound each other:

- It deletes **before** the database write, and before the commit too, so the inconsistency window spans the whole transaction, including a 300 ms HTTP call; any reader that misses in that window caches the old price.
- The keys have no TTL, so the old price lives until the next price change.
- The audit call inside the transaction makes the transaction longer.

Fix: write the DB, publish an event, delete in `AFTER_COMMIT` with retries, put a TTL on every key, and move the audit call out of the transaction (or through an outbox).
::::

## Remember

- [ ] Hit rate 95% → 99%: database load drops fivefold.
- [ ] Writers delete the key, never `SET` the new value.
- [ ] Commit the DB first, delete after, with a TTL; "delete first" is wrong for the whole DB write.
- [ ] Deleting inside `@Transactional` happens before commit; use `AFTER_COMMIT`.
- [ ] Filling from a lagging replica puts the old value back.
- [ ] `DEL` can fail: retry, outbox or CDC; the rare gap: double delete, version + tombstone, leases.

Further reading for the AI era: [LLM API cost and latency](/en/posts/chi-phi-va-do-tre-llm-api), token budgets, prompt caching and batching.

## Useful phrases for interviews

- "We use cache-aside with write-around: the database is the source of truth, and writers delete the key after commit."
- "I'd delete rather than update the cache, because two concurrent writers can land their cache writes in the opposite order."
- "Deleting after the commit leaves a much smaller window than deleting first, and the TTL bounds the worst case."
- "There's no transaction spanning the database and Redis, so invalidation has to be retryable, ideally driven by CDC or an outbox."
- "If the cache is filled from a replica, replication lag can put the old value right back, so we load from the primary on a miss."
- "For data that must never be stale, I wouldn't make the decision from the cache at all."
- "The hit rate matters more for database load than for latency: going from 95 to 99 percent cuts the load fivefold."
- "A versioned namespace lets us invalidate a whole group of keys with a single INCR instead of scanning the keyspace."
