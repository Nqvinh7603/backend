# @CacheEvict is called on this, so nothing is ever evicted

`changeRole` and `removeMember` call `evictPermissions(userId)` from inside the same class. That is a plain Java call on `this`, not through the Spring proxy, so the `@CacheEvict` advice never runs. An admin removes Bob from the org at 10:00; Bob's cached permissions stay and he keeps creating and deleting projects. With no TTL, the entry lives until the pod restarts or Caffeine evicts it for size.

Fix: evict through a proxy, and only after commit. Publish an event (`MemberRoleChanged`) and evict in a `@TransactionalEventListener(phase = AFTER_COMMIT)` on another bean, or call `cacheManager.getCache("permissions").evict(key)` from a `TransactionSynchronization.afterCommit`. Evicting before commit has its own race: a check between the evict and the commit reloads the old role into the cache.
