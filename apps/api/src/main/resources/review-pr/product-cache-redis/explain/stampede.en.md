# Concurrent misses all fall through to the DB (cache stampede)

Nothing coalesces requests on the miss path. A flash-sale product gets 3,000 requests/s; once its key is gone (price change, Redis eviction, a deploy that flushed the cache), every request that arrives while `findDetailById` runs (about 150 ms) misses and runs that query too: roughly 450 heavy queries for one key. The connection pool drains, and the whole site's p99 climbs with it.

Fix: only one request reloads a given key. Within one instance use single-flight (`ConcurrentHashMap<Long, CompletableFuture<…>>`). Across instances take a short lock with `SET key:lock NX PX 3000`; the others wait briefly or serve the stale copy. Refresh hot keys before they expire (refresh-ahead), and add jitter to TTLs so many keys do not expire together.
