---
title: "Reviewing a Redis distributed lock: six common bugs"
description: "A close read of a sample Redis distributed lock: a constant lock value with a blind DEL, a TTL multiplied by 1000 twice, parallel multi-key acquisition, async unlock, a broken retry loop, and leases that expire during failover. The rewrite, fencing tokens, and when to use the database's locks instead."
date: 2026-11-18
area: system-design
level: senior
kind: practice
series: backend-advanced
tags: [redis, distributed-lock, lua-script, fencing-token, redlock, code-review]
---

> **Caching** series: [1. Cache-aside and invalidation](/en/posts/cache-aside-va-invalidation) · [2. Cache failures: avalanche, breakdown, penetration](/en/posts/su-co-cache-avalanche-breakdown-penetration) · **3. Reviewing a Redis distributed lock**

A Redis distributed lock looks simple (`SET key value NX` and you're done), but its bugs only show up during a GC pause, a failover, or two requests racing within the same millisecond. This post reviews sample code from a flight-booking project, reproduces six bugs against Redis 7, and rewrites it. The last question is "do you need a Redis lock at all", so read [Transactions, isolation levels and locking](/en/posts/transaction-isolation-locking) first (database locks, `SELECT ... FOR UPDATE`, advisory locks).

:::summary
- Acquire: `SET key <random token> NX PX ttl`; release: a Lua script that compares the token before `DEL`.
- A constant value + a blind `DEL`: you delete someone else's lock, two clients enter the critical section.
- Several locks: acquire sequentially in sorted order, release only what you hold.
- Config durations carry their unit (`Duration`, `30s`): the sample turns 5 minutes into 9.5 years.
- A Redis lock is a **lease**: a GC pause or a failover gives two holders; you need a **fencing token**.
- For a database row, use conditional statements, versions, `FOR UPDATE` instead of a Redis lock.
- Trap #1: believing a Redis lock alone guarantees correctness.

**Picture it:** a Redis lock is a timed reservation ticket. When time runs out, someone else can take it even if you aren't done; only when the counter (the resource) checks ticket numbers does the holder of an old ticket get turned away.
:::

**At a glance:**

```mermaid
flowchart TD
  A{"Lock for what?"} -->|"A DB row"| B["Condition, version, FOR UPDATE"]
  A -->|"Work outside DB"| C["SET token NX PX ttl"]
  C --> D["Many locks: sorted order"]
  D --> E["Work within the lease"]
  E --> F["Unlock: Lua compares token"]
  E -.->|"GC pause, failover"| G["Two holders at once"]
  G --> H["Fencing token at resource"]
```

::::sheet
### Lock for saving work or correctness
The first review question: is this lock about **efficiency** (avoid doing work twice) or **correctness** (two holders at once means wrong data)?

| Kind | Example | Enough? |
| --- | --- | --- |
| Efficiency | Two pods send one email | One node `SET NX PX` |
| Correctness | One seat sold twice | Add a fencing token |

### Acquire and release correctly
Acquire with one atomic command carrying a **random token** and a TTL. Release and extend must **compare the token** in a Lua script, since Redis runs the whole script with nothing in between.

```lua
-- SET lock:order:42 <uuid> NX PX 30000
if redis.call('GET', KEYS[1]) == ARGV[1] then
  return redis.call('DEL', KEYS[1])
end
return 0
```

### Five code bugs in the sample
The sample locks with the constant `1` and releases with a blind `DEL`, deleting someone else's lock so two clients enter the **critical section**.

- TTL multiplied by 1000 twice: 5 minutes becomes 9.5 years
- Many locks acquired in parallel: crossed holds, **livelock**
- Async unlock on an unbounded thread pool
- Retry without jitter, `catch` returns `false` when Redis is down

### Lease expiry and fencing tokens
A Redis lock is a **lease**: it expires on its own. A GC pause longer than the TTL or a failover gives two holders; only a resource checking a **fencing token** stops the old one.

```mermaid
sequenceDiagram
  participant A
  participant B
  participant DB
  A->>A: lock, token 1, then GC pause
  B->>DB: TTL expired, B locks, writes token 2
  A->>DB: wakes up, writes token 1
  DB-->>A: rejected since 1 is below 2
```

### When to use the database's lock
Most "we need a distributed lock" cases are really two requests writing **the same DB row**. A DB lock lives in the transaction and is released on commit or when the connection dies.

```mermaid
flowchart TD
  A{"What needs locking"} -->|"A DB row"| B["Conditional UPDATE, unique"]
  B --> C["version or FOR UPDATE"]
  A -->|"External API, file, job"| D["Redis lock + token"]
```

### Remember
- Acquire: `SET key token NX PX ttl`; release: Lua compares token.
- Several locks: acquire sequentially in sorted order.
- Config durations use `Duration` (`30s`), never a bare `long`.
- For correctness: a fencing token checked by the resource.
### Interview points
- Why must unlock use Lua? → Compare token and delete in one atomic step.
- Is Redlock enough for correctness? → No, a paused client still writes stale data.
- When is a Redis lock unnecessary? → Data is a DB row: use conditions, versions.
### Common mistakes
- Believing a Redis lock alone guarantees correctness.
- Failing midway, then unlocking keys you never acquired.
- Swallowing `InterruptedException` inside the retry loop's `catch (Exception)`.
::::

## 1. Two reasons to want a lock

**Key idea:** the first review question: is this lock about **saving work** or about **correctness** (Martin Kleppmann's split)?

| Kind | Example | If the lock fails | What you need |
| --- | --- | --- | --- |
| Efficiency | Two pods sending the same report email | Some wasted work | One Redis node with `SET NX PX` |
| Correctness | One seat sold to two people | **Wrong data** | A fencing token, or the database's locks (section 6) |

## 2. The right primitive

**Key idea:** acquire with one atomic command carrying a random token and a TTL; release and extend both compare the token inside a Lua script.

```
SET lock:order:42 <random token> NX PX 30000
```

`NX`: only one client gets it; `PX 30000`: expires after 30 seconds if the client dies; a **random token** (UUID): when unlocking, the client proves the lock is **still its own**.

Redis runs the whole Lua script without interleaving other commands, so compare-and-delete becomes one step:

```lua
if redis.call('GET', KEYS[1]) == ARGV[1] then return redis.call('DEL', KEYS[1]) end
return 0
```

Extending the lease (for work that runs longer than the TTL) compares the token too: `if GET == token then PEXPIRE`.

## 3. The code under review

**Key idea:** `RedisService` locks with the constant value `1` and unlocks with `delete(key)`; `DistributedLockService` acquires several keys in parallel and unlocks asynchronously.

::::deep[Excerpts from the sample code and how I rebuilt it]
| Where | What the sample does |
| --- | --- |
| `lock(key, ttl)` / `unlock(key)` | `setIfAbsent(key, 1, ttl)` / a plain `delete(key)` |
| `lockWithRetry` | Exponential backoff (50 ms × 2^n) until the total wait exceeds a timeout |
| `DistributedLockService` | Reads the TTL and timeout from config, multiplies them by 1000 in `@PostConstruct` |
| `lockWithRetry(List<String>)` | Acquires **the keys in parallel** on a thread pool, unlocks everything if any one fails; `unlock` runs asynchronously |

The lines worth looking at (quoted minimally):

```java
return redisTemplate.opsForValue().setIfAbsent(key, DefaultValue.NUMBER_ONE, ttlMillisecond, TimeUnit.MILLISECONDS);
...
public void unlock(String key) { redisTemplate.delete(generateKey(key)); }
...
lockTTL = lockTTLInSecond * 1000;                       // @PostConstruct
return redisService.lock(lockKey, lockTTL * 1000);      // lock()
...
if (!lockResult) { unlock(lockResultList.keySet()); }   // lockWithRetry(List)
CompletableFuture.runAsync(() -> redisService.unlock(lockKey), executor);
```

I rebuilt each behaviour with Jedis against Redis 7 to run the scenarios in section 4.
::::

## 4. Six bugs

**Key idea:** the first five are code bugs you can fix; the sixth is in the nature of a lease, and no client code can cure it.

| # | Bug | Consequence | Fix |
| --- | --- | --- | --- |
| 1 | Constant value + blind `DEL` | Deletes other clients' locks | Random token + Lua |
| 2 | TTL multiplied by 1000 twice | 5 minutes becomes 9.5 years | `Duration` in config |
| 3 | Several keys in parallel, no order | Crossed holds, livelock | Sorted order or Lua |
| 4 | Async unlock | Lock still there after the method returns | Synchronous unlock in `finally` |
| 5 | The retry loop | Wasted sleep, swallowed Redis errors | Deadline + jitter, throw exceptions |
| 6 | Lease expiry, failover | Two holders at once | Fencing token |

### Bug 1: a constant lock value and a blind `DEL`

Every client sets the same value `1`, and `unlock` deletes without asking whose lock it is:

1. A takes the lock with a 200 ms TTL, then pauses for 300 ms (GC, a slow query).
2. The lock expires and B takes it.
3. A wakes up, runs `finally { unlock }` and deletes **B's lock**.
4. C takes the lock: B and C are both in the critical section.

```
A lock(200ms): true
B lock: true
C lock while B still works: true  <- B and C both inside
```

:::pitfall[Unlocking with a `DEL` that doesn't check the owner deletes other clients' locks]{level=senior}
With `DEL key` as unlock, a client whose lock has expired deletes the lock another client just acquired. Use a random token per acquisition; unlock by comparing the token and deleting inside Lua (`if GET == token then DEL`).
:::

::::deep[Token + Lua blocks it, and unlocking keys you never got]
The critical section is the code only one party may run at a time. The same scenario with a token and Lua:

```
A unlock with stale token: false
C lock while B works: false
B extend: 1, pttl=30000
B unlock: true
```

It gets worse in `lockWithRetry(List)`: when one key can't be acquired, the code unlocks **every** key in the result map, including the ones it **didn't** get, which deletes locks other clients hold:

```
B results: {lock:seat:1=true, lock:seat:2=false}
seat 2 still locked by A? false  <- A's lock deleted by B
```

When acquiring several keys fails halfway, release only the keys you actually hold.
::::

### Bug 2: the TTL is multiplied by 1000 twice, and the config keys don't match

`lockTTLInSecond` is multiplied by 1000 in `init()`, then `lock()` multiplies by 1000 **again**; the config `ttl: 300000` (most likely meant as 300,000 ms = 5 minutes) becomes:

```
intended 300000 ms = 5.0 min; actual 300000000000 ms = 9.5 years
```

:::pitfall[Unitless `long` durations in config lead to TTLs that are off by a factor of thousands]{level=mid}
`ttl: 300000` doesn't say seconds or milliseconds, and each layer guesses differently. Use `java.time.Duration` in `@ConfigurationProperties` (`ttl: 30s`, `max-wait: 2s`), and add `@Validated` so nonsense config fails at startup.
:::

::::deep[The 83-hour path, the `timeout` placeholder and config bounds]
- The `lockWithRetry` path multiplies only once, so the same config gives an 83-hour TTL there. A pod that dies while holding a lock leaves the resource locked for 83 hours (or 9.5 years).
- The variable name `lockTTLInSecond` says seconds, but the value 300000 is most likely milliseconds.
- The code also reads `${app.transaction.lock.timeout}`, but the config file only has `ttl` and `wait`. A placeholder without a default stops Spring from starting (`Could not resolve placeholder`). Another branch of the repo patches it with a default value, which hides the bug rather than fixing it.
- With `Duration`, Spring Boot converts it, the unit lives in the value itself, and nobody multiplies by hand. Sane bounds for `@Validated`: a TTL between 1 second and a few minutes, instead of misbehaving at runtime.
::::

### Bug 3: acquiring several keys in parallel, in no particular order

X needs {1, 2}, Y needs {2, 1}: X holds 1, Y holds 2, both retry on the same backoff schedule, both fail, both release, and it repeats. That's a **livelock**. Fix: sort the keys and acquire them **sequentially**, or use one all-or-nothing Lua script.

```
A locks {seat:2}: 1
B locks {seat:1, seat:2}: 0
seat:1 left behind by B? false
B unlock-all removes only its own: 0
```

::::deep[The two fixes and their trade-off]
The sample locks several seats with parallel `CompletableFuture`s, so there is no order, and the backoff has no jitter. A livelock is like a deadlock, except both keep running and neither makes progress. Combined with bug 1, each release also deletes the other side's lock.

- **A global order**: sort the keys and acquire them sequentially; on failure, release what you took in reverse order. Two requests with overlapping sets always fight over the smallest key first, so they can't hold each other's keys.
- **All or nothing** in one Lua script: check that no key exists, then set them all. On Redis Cluster, all keys in a script must be in the same slot, so use a hash tag: `{flight:9}:seat:1`, `{flight:9}:seat:2`.

:::tradeoff[Multiple locks: sequential in sorted order or one all-or-nothing Lua script]{level=senior}
- **Sequential in sorted order**: works on any topology, keys can live in different slots; but costs N round-trips and holds the first locks longer while waiting for the later ones.
- **All-or-nothing Lua**: one round-trip, never holds a partial set; but on Cluster every key must share a slot (the hash tag puts them all on one node, which can become a hot key), and a longer script blocks Redis longer.
- **Parallel without order** (like the sample code): fast without contention, but holds keys crosswise and livelocks under contention. Don't.
:::
::::

### Bug 4: async unlock on an unbounded thread pool

`unlock` pushes the `DEL` onto `Executors.newCachedThreadPool()` and returns immediately, while the lock **still exists** and nobody sees a failed unlock. Unlock is a sub-millisecond round-trip: call it **synchronously** in `finally` (or in the `close()` of try-with-resources), and log when the script returns 0.

::::deep[Consequences of async unlock]
- The method returns while the lock still exists; the same user's next request may be rejected.
- Nobody notices a failed unlock: the exception sits in a future nobody reads.
- A pod shutting down can lose pending unlock tasks, leaving the lock in place until the TTL (9.5 years, per bug 2).
- `newCachedThreadPool` has no thread limit; when Redis is slow, every lock and unlock adds a thread, and the service dies from running out of threads.
- The script returning 0 means the lock expired before release, so the critical section may have overlapped.
::::

### Bug 5: the retry loop

```java
do {
    if (setNx(key, keyTTL)) return true;
    wait = INIT_INTERVAL * (long) Math.pow(MULTIPLIER, retries);
    Thread.sleep(wait);
    retries++;
    totalWait += wait;
} while (totalWait <= retryTimeout);
```

The last sleep is never followed by a retry, there's no jitter, no cap per wait, and the `catch` swallows every error.

:::pitfall[`catch (Exception) { return false; }` turns "Redis is down" into "lock is busy"]{level=mid}
The caller can't tell "busy" (409, retry later) from "Redis is down" (503, a circuit breaker, a database lock), and `InterruptedException` is swallowed. Return `Optional.empty()` for "busy" and let infrastructure exceptions propagate.
:::

::::deep[Each bug in the retry loop]
- **Sleeps, then doesn't retry**: the sleep that pushes `totalWait` past the timeout is the last thing the loop does; it exits without calling `setNx` again. With a 10-second timeout, that last 6.4-second sleep is pure waste.
- **No jitter** (random spread): clients that start together retry together and keep colliding in waves.
- **No cap per wait**: 50 ms × 2^n grows to tens of seconds.
- `totalWait` ignores round-trip time; use a deadline based on `System.nanoTime()`.
- `catch (Exception e) { return false; }`: catching `Exception` swallows `InterruptedException`, losing the interrupt flag so the thread won't stop when the app shuts down. Declare `throws InterruptedException` (or call `Thread.currentThread().interrupt()` again).
::::

### Bug 6: expiring leases, failover, and why you need fencing tokens

Even with the five bugs fixed, a Redis lock is still a **lease**. It fails when **the client pauses longer than the TTL** (GC, a frozen VM, a slow query), or on **failover**: replication is asynchronous, so the replica is promoted **without** the lock. The real fix is a **fencing token**: every acquisition gets an increasing number (`INCR`), and **the resource rejects** any number lower than the highest it has seen.

```sql
UPDATE seat SET holder = :holder, fence = :token
WHERE id = :id AND fence < :token;      -- 0 rows means the token is stale: stop
```

```
B writes with token 2: true
A (woke up) writes with token 1: false
stored value: B
```

Measured in [Optimistic or pessimistic locking](/en/posts/optimistic-va-pessimistic-locking): a Redis lock with a 5 ms TTL around 10 ms of work sold 311 seats on a 100-seat flight; the same lock plus a `version` check on write (acting as the fencing token) sold exactly 100.

::::deep[Redlock, Redisson and the history of SET NX PX]
- Pause: a stop-the-world GC, a frozen VM, a slow database query; the client doesn't know it lost the lock and keeps writing. Failover: A takes the lock on the primary, the primary dies before the write reaches the replica, the replica is promoted without the lock, and B takes it. The client sends the fencing token with every write.
- Redlock (acquiring on a majority of N independent Redis nodes) handles failover if its assumptions about clocks and delays hold. Kleppmann showed it can't save a paused client: no time-based lock can stop one.
- In a real PR, these bugs have to become comments the author can act on. The "worked review 2" section of [Code review: two worked reviews](/en/posts/code-review-bat-dong-va-review-mau) turns these same bugs into labelled review comments (TODO, QUESTION, FYI), each with a concrete consequence ("a 30-second lock becomes an 8-hour one") and a fix.

:::tradeoff[Single-node Redis lock, Redlock, a Redisson watchdog or fencing tokens]{level=senior}
- **Single node `SET NX PX` + token**: enough for an **efficiency** lock; loses the lock on failover or on a pause longer than the TTL.
- **Redlock**: survives some nodes dying, but costs N independent nodes, depends on clock assumptions, and doesn't protect against a paused client.
- **Redisson** (`RLock`): per-thread tokens, a watchdog that renews every `lockWatchdogTimeout/3` (30 seconds by default) when no lease time is given, reentrancy, and waiting via pub/sub instead of polling. The watchdog lowers the risk of expiry during long work, but if the JVM pauses, so does the watchdog.
- **Fencing tokens** at the resource: the only thing that makes a lock **correct** when leases expire; requires a resource that can check the token (easy for a database, usually impossible for a third-party API).
:::

:::til[`SET NX PX` replaced `SETNX` + `EXPIRE`]{level=junior}
Old code often does `SETNX key 1` followed by `EXPIRE key 30`: two non-atomic commands, so a client that dies between them leaves a lock that never expires. Since Redis 2.6.12, `SET key value NX PX ms` does both in one command, and Spring Data Redis's `setIfAbsent(key, value, Duration)` sends exactly that. Redis 6.2 added `SET ... GET` and Redis 7 added `EXPIRETIME`, both handy when debugging locks.
:::
::::

## 5. The rewrite

**Key idea:** the API returns a `Lease` that is `AutoCloseable`, so with try-with-resources it can't be forgotten.

```java
try (var lease = lock.tryAcquire("order:" + orderId, Duration.ofSeconds(30), Duration.ofSeconds(2))
        .orElseThrow(() -> new OrderBusyException(orderId))) {      // mapped to 409
    // critical section: short, and no outbound call without a timeout
}
```

Inside: a random token, unlock and extend via token-checking Lua, retries against a deadline with jitter; "busy" is `Optional.empty()`, a Redis failure is an exception. With Redisson you don't need to write this class, but you still need fencing tokens.

::::deep[The full RedisLock class]
```java
@Component
public class RedisLock {
    private static final Logger log = LoggerFactory.getLogger(RedisLock.class);
    private static final RedisScript<Long> UNLOCK = new DefaultRedisScript<>("""
        if redis.call('GET', KEYS[1]) == ARGV[1] then return redis.call('DEL', KEYS[1]) end
        return 0
        """, Long.class);
    private static final RedisScript<Long> EXTEND = new DefaultRedisScript<>("""
        if redis.call('GET', KEYS[1]) == ARGV[1] then return redis.call('PEXPIRE', KEYS[1], ARGV[2]) end
        return 0
        """, Long.class);

    private final StringRedisTemplate redis;

    public RedisLock(StringRedisTemplate redis) { this.redis = redis; }

    /** Empty means "busy"; an exception means "Redis is unavailable". */
    public Optional<Lease> tryAcquire(String name, Duration ttl, Duration maxWait) throws InterruptedException {
        String key = "lock:" + name;
        String token = UUID.randomUUID().toString();
        long deadline = System.nanoTime() + maxWait.toNanos();
        long backoffMs = 20;
        while (true) {
            if (Boolean.TRUE.equals(redis.opsForValue().setIfAbsent(key, token, ttl))) {
                return Optional.of(new Lease(key, token));
            }
            long remainingMs = (deadline - System.nanoTime()) / 1_000_000;
            if (remainingMs <= 0) return Optional.empty();
            long jittered = ThreadLocalRandom.current().nextLong(backoffMs / 2, backoffMs + 1);
            Thread.sleep(Math.min(jittered, remainingMs));      // InterruptedException propagates
            backoffMs = Math.min(backoffMs * 2, 500);
        }
    }

    /** Several resources: a global order, all or nothing, release only what we hold. */
    public Optional<List<Lease>> tryAcquireAll(List<String> names, Duration ttl, Duration maxWait) throws InterruptedException {
        List<Lease> held = new ArrayList<>();
        for (String name : names.stream().distinct().sorted().toList()) {
            Optional<Lease> lease = tryAcquire(name, ttl, maxWait);
            if (lease.isEmpty()) {
                held.reversed().forEach(Lease::close);
                return Optional.empty();
            }
            held.add(lease.get());
        }
        return Optional.of(held);
    }

    public final class Lease implements AutoCloseable {
        private final String key;
        private final String token;

        private Lease(String key, String token) { this.key = key; this.token = token; }

        public boolean extend(Duration ttl) {
            return Long.valueOf(1).equals(redis.execute(EXTEND, List.of(key), token, String.valueOf(ttl.toMillis())));
        }

        @Override
        public void close() {
            Long deleted = redis.execute(UNLOCK, List.of(key), token);
            if (deleted == null || deleted == 0) {
                log.warn("lock {} had expired before release: another holder may have run concurrently", key);
            }
        }
    }
}
```

`List.reversed()` comes from Java 21 (Sequenced Collections).
::::

## 6. When you don't need a Redis lock

**Key idea:** most "we need a distributed lock" cases are really two requests that must not overwrite each other on **the same database row**; then the database locks better than Redis.

A database lock lives inside the transaction, is released on commit, rollback or a dropped connection, and never expires halfway through.

| Mechanism | Use when |
| --- | --- |
| Conditional statement, unique constraint | Try first: no lock at all, strictly correct |
| Optimistic locking (a `version` column) | Rare conflicts |
| `SELECT ... FOR UPDATE` | You must read and then decide inside one transaction |
| Advisory lock | A named lock without a row |
| Redis lock + fencing token | Work outside a database transaction, or the database is the bottleneck |

::::deep[Each database locking mechanism in detail]
:::tradeoff[A Redis lock or the database's own mechanisms]{level=senior}
- **A conditional statement** (`UPDATE seat SET holder=? WHERE id=? AND holder IS NULL`) or a **unique constraint**: no lock at all, fastest, and strictly correct. Try this first.
- **Optimistic locking** (a `version` column): for rare conflicts, holds nothing between requests.
- **`SELECT ... FOR UPDATE`** (with `ORDER BY` to avoid deadlocks, `SKIP LOCKED` for queues): when you must read and then decide inside one transaction.
- **Advisory locks** (`pg_advisory_xact_lock(hash)` on PostgreSQL, `GET_LOCK()` on MySQL): named locks without a row, released when the transaction ends (Postgres's `_xact` variant).
- **A Redis lock**: when the work to protect is **not** inside a database transaction (calling an external API, processing a file, a job running on many pods), or the database is the bottleneck. Add fencing tokens if it must be correct.
- Details of the database mechanisms: [Transactions, isolation levels and locking](/en/posts/transaction-isolation-locking).
:::
::::

## Exercises

### Exercise 1: a local cache for the airport list

Task: implement a read-aside local cache with a TTL for the list of airports (code, name). Libraries are allowed; a database is optional, and you may hardcode the list.

::::deep[Solution to Exercise 1: Caffeine, Spring `@Cacheable` and a review of a common solution]
**Solution 1: plain Caffeine, to see the behaviour clearly.**

```java
record Airport(String code, String name) {}

Cache<String, List<Airport>> cache = Caffeine.newBuilder()
    .expireAfterWrite(Duration.ofSeconds(1))
    .maximumSize(1_000)
    .recordStats()
    .build();

List<Airport> airports() {
    return cache.get("all", k -> loadFromDb());   // read-aside + per-key single-flight
}
```

A run (the loader simulates a 200 ms query, TTL 1 second):

```
miss -> load from DB
hit (3 airports)
hit (3 airports)
after TTL: expired, next read goes to DB
naive check-then-put, 100 threads: DB calls = 100
cache.get(key, loader), 100 threads: DB calls = 1
cached list after a caller mutated it: [HAN, SGN, XXX]
```

The last line is the trap: the cache holds a **reference**, so any caller that "just filters" the list it got back modifies the cached copy for every other request. Store `List.copyOf(...)` (immutable).

**Solution 2: Spring Boot 3 with `@Cacheable`.**

```java
@Configuration
@EnableCaching
class LocalCacheConfig {
    @Bean
    CacheManager localCacheManager(@Value("${app.cache.airports.ttl:10m}") Duration ttl) {
        CaffeineCacheManager manager = new CaffeineCacheManager("airports");
        manager.setCaffeine(Caffeine.newBuilder()
            .expireAfterWrite(ttl)
            .maximumSize(10_000)
            .recordStats());                     // exposed via Actuator: cache.gets{result=hit|miss}
        manager.setAllowNullValues(false);
        return manager;
    }
}

@Service
class AirportService {
    private final AirportRepository repository;

    AirportService(AirportRepository repository) { this.repository = repository; }

    @Cacheable(cacheNames = "airports", key = "'all'", sync = true)
    public List<Airport> findAll() {
        log.info("airports: cache miss, loading from DB");
        return List.copyOf(repository.findAll());
    }
}
```

With `logging.level.org.springframework.cache=TRACE`, the first call logs "No cache entry for key 'all'" along with the SQL, and later calls log "Cache entry for key 'all' found".

**Reviewing a common solution.** It puts `@Cacheable(key = "#root.methodName", cacheNames = "localCache", cacheManager = "localCacheManager")` on the repository's `findAll()`, uses Caffeine with `expireAfterWrite(20s)`, and marks the `CaffeineCacheManager` as `@Primary`. That's fine for the exercise, but in production:

- **Key collisions**: one shared cache called `localCache` keyed by **method name**. Another repository with a `findAll()` using this cache would get the airport list when asking for airlines, and then a `ClassCastException`. Use one cache name per kind of data and keys that describe the content.
- **No `sync = true`**: every 20-second expiry is a small stampede (100 concurrent requests = 100 queries, as measured above).
- **No `maximumSize`**: the cache is unbounded; with parameterised keys, memory grows forever.
- **One copy per pod**: N pods expire at different times, so pod A may see a new airport while pod B doesn't yet. Acceptable for rarely-changing data; otherwise use Redis or broadcast invalidation (Redis pub/sub, client-side caching).
- **Returning a mutable list** from the cache (the trap in the last line of the run).
- **`@Primary` on the local cache manager**: every `@Cacheable` without an explicit `cacheManager` silently becomes a local cache, including things that should live in Redis.

:::pitfall[A shared cache name keyed by method name makes same-named methods return each other's data]{level=mid}
`@Cacheable(cacheNames = "localCache", key = "#root.methodName")` on the `findAll()` of two repositories produces the same key `findAll` in the same cache: whichever runs second gets the first one's result, then a `ClassCastException` somewhere else. Give each kind of data its own cache name and keys that describe the content (`'all'`, `#id`). The default `SimpleKeyGenerator` only uses the parameters, so it can't tell the two methods apart either.
:::
::::

### Exercise 2: choose the locking for seat holds

Task: an API holds seats on a flight, 1–4 seats per request, stored in a PostgreSQL table `seat(flight_id, seat_no, holder, held_until)`. Do you need a Redis lock?

::::deep[Solution to Exercise 2: let PostgreSQL do the locking]
No. Holding a seat means writing those very rows, so let the database lock them:

```sql
BEGIN;
SELECT seat_no FROM seat
WHERE flight_id = :f AND seat_no = ANY(:seats)
  AND (holder IS NULL OR held_until < now())
ORDER BY seat_no            -- fixed order: no deadlock between overlapping requests
FOR UPDATE;
-- if every seat came back, UPDATE ... SET holder = :user, held_until = now() + interval '10 minutes'; otherwise ROLLBACK
COMMIT;
```

For a single seat, one `UPDATE ... WHERE holder IS NULL` followed by a check of the affected row count is enough. A Redis lock only becomes necessary if holding a seat also calls an external system with no shared transaction; then add a fencing token stored in the `seat` table.
::::

### Exercise 3: two requests booking the same seat

The task: two requests arrive at the same moment, both trying to book seat A34_S012C on flight FA634. Use a Redis distributed lock so only one request is processed at a time. No database or booking logic is required.

::::deep[Solution to Exercise 3: Jedis, a token, and re-checking after the lock]
Here's a solution with Jedis 5.2 (no Spring), run against Redis 7.4 on JDK 21. The "database" is a `ConcurrentHashMap` from seat to holder, which is enough to see who wins:

```java
enum Result { BOOKED, SEAT_BUSY, SEAT_TAKEN }

static final String UNLOCK = """
    if redis.call('GET', KEYS[1]) == ARGV[1] then return redis.call('DEL', KEYS[1]) end
    return 0
    """;
static final Map<String, String> seatOwner = new ConcurrentHashMap<>();   // simulated "DB"

static Result book(JedisPooled redis, String flight, String seat, String user) throws InterruptedException {
    String key = "lock:seat:" + flight + ":" + seat;                     // lock exactly this resource
    String token = UUID.randomUUID().toString();                          // a fresh token per acquisition
    String ok = redis.set(key, token, SetParams.setParams().nx().px(10_000));
    if (!"OK".equals(ok)) return Result.SEAT_BUSY;                        // someone else holds it: return 409
    try {
        if (seatOwner.containsKey(seat)) return Result.SEAT_TAKEN;         // re-check AFTER getting the lock
        Thread.sleep(100);                                                 // pretend to write the DB, call an API
        seatOwner.put(seat, user);
        return Result.BOOKED;
    } finally {
        redis.eval(UNLOCK, List.of(key), List.of(token));                  // delete only if it's still our lock
    }
}
```

Two threads wait on a `CountDownLatch` and then call `book(redis, "FA634", "A34_S012C", ...)` together. Output:

```text
alice -> SEAT_BUSY
bob -> BOOKED
owner = bob
lock left = false
rounds with booked != 1: 0
```

The last line comes from a tougher check: 200 rounds, each with 8 threads racing for a new seat, and every round ends with exactly one `BOOKED`. The lock is cleaned up every time (`lock left = false`).

Three things make this correct:

- A random token plus a compare-and-delete script for unlocking (bug 1 above).
- Re-checking the seat **after** acquiring the lock: a losing request can grab the lock right after the winner releases it, and must then answer `SEAT_TAKEN` instead of overwriting.
- Answering "busy" (409, client retries) instead of waiting forever.

In a real system, as Exercise 2 says, a conditional statement in the database is still the last line of defence; the Redis lock only reduces contention before you hit the database.
::::

Other Redis data structures and deployment modes are covered in the [Redis series](/en/posts/redis-ben-trong-vi-sao-nhanh).

## Remember

- [ ] Unlock compares the token in Lua; a blind `DEL` deletes someone else's lock after a GC pause.
- [ ] Several locks: sorted order, or all-or-nothing Lua with a hash tag.
- [ ] Unlock synchronously; retry against a deadline with jitter, never swallow Redis errors.
- [ ] Config durations use `Duration`, never a unitless `long`.
- [ ] A Redis lock is a lease; Redlock can't save a paused client, fencing tokens can.
- [ ] If the data is a database row, use the database's locks.

## Useful phrases for interviews

- "The first question I ask is whether this lock is for efficiency or for correctness."
- "Every acquisition gets a random token, and we release with a Lua script that compares it before deleting."
- "A Redis lock is a lease: it expires whether or not you're finished, so the critical section has to be short."
- "On a failover with asynchronous replication, a lock that was just granted can disappear."
- "For correctness, the resource itself has to reject stale writers, which is what fencing tokens are for."
- "We acquire multiple locks in a fixed sorted order and release only the ones we actually hold."
- "If the data is a database row, I'd rather use a conditional update or SELECT FOR UPDATE than a Redis lock."
- "Durations in config should carry their unit, like 30s, so nobody multiplies by a thousand twice."
