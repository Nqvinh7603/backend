---
title: "How do MyBatis's L1 and L2 caches differ? Should you enable the L2 cache in production?"
level: mid
access: pro
order: 240
tags: [mybatis, cache, consistency]
posts: [orm-va-jpa, cache-aside-va-invalidation]
related: [mybatis-n-plus-one-nested-select, jpa-persistence-context-first-level-cache, cache-aside-pattern]
---

## Short answer

The **L1 cache** lives in **one `SqlSession`** and is on by default: running the same statement with the same parameters again in that session returns the earlier result. With Spring, a session lives **inside one transaction**, so L1 only helps within that transaction. The **L2 cache** is shared across sessions per **mapper namespace** and must be enabled with `<cache/>`; it's cleared for the whole namespace on any write there, and **each instance has its own copy**. Multi-instance production setups usually **leave L2 off** and cache at the service layer with Redis.

## 1. How do the two levels differ?

| Criterion | L1 | L2 |
|---|---|---|
| Scope | One `SqlSession` | One mapper namespace, all sessions |
| Default | On | Off, needs `<cache/>` |
| Cleared on | Insert/update/delete, commit, rollback, session close | Any write in the namespace |
| Multiple instances | Not relevant | One copy per JVM, they diverge |

## 2. What traps does L1 have?

```java
@Transactional
void process(long id) {
    User a = mapper.findById(id);   // hits the DB
    a.setName("temp");              // modify the returned object
    User b = mapper.findById(id);   // from L1: the very same object a, name = "temp"
}
```

L1 returns **the same object**, so modifying it modifies the "cached result" too. Without a transaction, every mapper call is a new session and L1 does almost nothing. Set `localCacheScope=STATEMENT` to switch it off entirely when needed.

## 3. Why does L2 easily return stale data?

- **Writes from another namespace**: `OrderMapper` has a query joining `users`; `UserMapper` updates a user but only clears `UserMapper`'s cache, so `OrderMapper`'s cache keeps the old name.
- **Multiple instances**: instance A updates, instance B keeps returning its old cache.
- **Writes outside MyBatis** (hand-run SQL, other services): nobody clears the cache.
- **Write-heavy tables**: the cache is cleared constantly and only adds overhead.

## 4. So how should you cache?

| Data | Approach |
|---|---|
| Rarely changing lookups (provinces, config) | L2 with a short TTL, or an in-memory cache (Caffeine) with expiry |
| Business data, multiple instances | Spring Cache + Redis at the service layer, evict by key on write |
| Must be exact (balances, stock) | Don't cache; read the DB |

## Summary

- L1: one session, on by default, returns the same object.
- In Spring, L1 lives only within one transaction.
- L2: per namespace, cleared namespace-wide on writes, one copy per instance.
- Multiple instances: cache in the service with Redis, not L2.

## Follow-up questions

- **Why must entities be `Serializable` for L2?** By default `readOnly="false"`, so MyBatis returns copies via serialization to stop callers from altering the cached copy.
- **Can L2 use Redis?** There's an adapter (`mybatis-redis`), but eviction is still namespace-wide; caching in the service gives better control of keys and TTLs.
- **Is L1 like Hibernate's first-level cache?** Similar in scope, but MyBatis has no dirty checking: modifying an object doesn't write it to the DB.
- **Trap:** "Turning on L2 is free DB load reduction." The price is stale data that's hard to notice.
