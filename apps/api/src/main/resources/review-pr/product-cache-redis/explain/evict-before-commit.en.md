# The cache is deleted before the price change commits

`redis.delete` runs inside `@Transactional`, that is, before the commit. Between the delete and the commit, a request misses, reads the DB (READ COMMITTED does not see the new price yet) and writes the old price back to Redis. After the commit the cache still holds the old price; with keys that have no TTL, it stays forever. On rollback the delete cannot be undone either, but that only costs one miss.

Fix: delete after the commit: `TransactionSynchronization.afterCommit`, or publish an event handled by `@TransactionalEventListener(phase = AFTER_COMMIT)`. A small window remains (a reader loads from the DB before the commit and writes the cache after the delete), so keep the TTL as a safety net; for stricter needs, delete again a few hundred ms later or drive invalidation from CDC.
