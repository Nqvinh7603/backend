**Request changes.** Cache-aside is the right pattern for this page, but the miss path is unprotected: the moment a hot key disappears, every concurrent request hits Postgres.

**Blocking**
- `ProductQueryService.java:39`: no single-flight on a miss; a flash-sale product at 3,000 req/s sends hundreds of identical heavy queries while one reload runs, draining the connection pool.

**Should fix**
- `ProductQueryService.java:41`: the `NOT_FOUND` marker has no TTL; a product requested before it exists stays 404 after it is created.
- `ProductAdminService.java:24`: the key is deleted inside the transaction, before commit; a concurrent miss writes the old price back.
- `ProductQueryService.java:30` and `:44`: Redis errors propagate, so a Redis outage takes the product page down even though the DB is fine.
- `ProductQueryService.java:44`: entries are written without a TTL, so any missed invalidation is permanent.

**What's good**
- Deleting the key on update (rather than writing the new value) is the right invalidation choice.
- `KEY_PREFIX` is shared by both services, so reader and writer cannot drift apart.

**Tests to add**
- Delete a hot key, fire 200 concurrent `getProduct` calls, assert `findDetailById` ran once.
- Testcontainers Redis + Postgres: update a price while a reader races the commit; assert the cache ends with the new price.
