# When Redis fails, the product page fails with it

A cache is only there to speed things up, but here every Redis call sits directly on the read path: if Redis is slow or down, `get` throws `RedisConnectionFailureException` (or hangs until the timeout) and the product page returns 500, even though Postgres is fine. A failure in the `set` after the DB read also ruins a response that could have been served. So does a corrupt cache entry: `fromJson` throws `IllegalStateException` instead of dropping the entry and reading the DB again.

Fix: the cache must fail open. Wrap Redis reads and writes in try/catch; on failure log, count a metric and go straight to the DB. Set a short timeout (for example `spring.data.redis.timeout: 200ms`) and a circuit breaker so that when Redis is down no request waits for the full timeout. With the cache off the DB must cope: bound concurrency on the miss path.
