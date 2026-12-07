# Product detail keys never expire

`set(key, value)` has no TTL. Any write path that forgets to delete the key (a bulk price import in SQL, a stock sync job, a cache delete that failed) leaves the old copy there forever, with no safety net. Keys that never expire also fill Redis: with `maxmemory-policy noeviction` (the default) writes start failing with OOM errors; with `volatile-*` policies, keys without a TTL are never chosen for eviction.

Fix: always write with a TTL, for example 10 minutes plus some tens of seconds of jitter: `set(key, json, ttl)`. The TTL bounds how stale data can get; deleting the key on writes only makes fresh data show up sooner. Without a TTL, one corrupt entry (`fromJson` throwing "Corrupt cache entry", say after a field of `ProductDetail` changed) breaks that product forever; delete corrupt entries and reload from the DB.
