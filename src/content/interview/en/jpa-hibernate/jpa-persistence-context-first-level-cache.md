---
title: "What are the JPA persistence context and first-level cache? How do they differ from the second-level cache?"
level: junior
access: pro
order: 210
subtopic: persistence-context
tags: [persistence-context, cache, entitymanager]
posts: [jpa-persistence-context-va-n-plus-1]
related: [jpa-entity-states-persist-merge, jpa-dirty-checking-flush-commit]
---

## Short answer

The **persistence context** is the set of entities an `EntityManager` is managing, usually living exactly as long as **one transaction**. It acts as the **first-level cache**: within one context, two `find`s for the same id run one SELECT and return **the same object** (identity map). The **second-level cache** is shared across transactions, must be enabled separately and brings an invalidation problem.

## 1. What are the traits of the first-level cache?

- **Always on**, can't be disabled, scoped to one context.
- **Guarantees identity**: `em.find(User.class, 1) == em.find(User.class, 1)`.
- **Basis of dirty checking**: keeps a snapshot at load time to compare at flush.
- **Only `find`/`getReference` by id** check the cache first; JPQL still runs SQL against the DB.

```java
User a = em.find(User.class, 1L);   // SELECT
User b = em.find(User.class, 1L);   // no SELECT
a == b;                              // true
```

## 2. `EntityManager` isn't thread-safe, so how can it be injected into a singleton?

| Object | Thread-safe | Lifetime |
|---|---|---|
| `EntityManagerFactory` | Yes | One per app, expensive to create |
| `EntityManager` | No | Per transaction |

Spring injects a **shared proxy**. On each call, the proxy finds the real `EntityManager` bound to the current thread's transaction (via `TransactionSynchronizationManager`).

## 3. How does the second-level cache differ?

| Criterion | First-level | Second-level |
|---|---|---|
| Scope | One `EntityManager` | The whole `SessionFactory` |
| Enabled | Always | Must be configured (Ehcache, Caffeine, Infinispan via JCache) |
| Risk | A bloated context | Stale data when other write paths exist |

It fits data that is **read heavily and rarely changed** (catalogs, settings) and **written only through Hibernate**. If other services or plain SQL write the same tables, the cache goes stale; with several instances you need a distributed cache or accept a TTL.

## Summary

- Persistence context = first-level cache, living per transaction.
- Same id in one context: same object, one SELECT.
- The `EntityManager` goes through Spring's proxy, so it's safe in singletons.
- The second-level cache is shared, opt-in and easily stale.

## Follow-up questions

- **Processing 1 million entities in one context?** The context bloats; `flush()` + `clear()` per batch.
- **Caching that's easier to control than 2LC?** At the service layer: Redis, `@Cacheable` on DTOs.
- **Is there a query cache?** Yes, optional within 2LC, but it's invalidated whenever a related table changes.
- **Trap:** "The first-level cache speeds up later requests." It's gone when the transaction ends.
