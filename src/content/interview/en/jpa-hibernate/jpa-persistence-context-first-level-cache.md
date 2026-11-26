---
title: "What are the JPA persistence context and first-level cache? How do they differ from the second-level cache?"
level: junior
access: pro
order: 30
tags: [persistence-context, cache, entitymanager]
posts: [jpa-persistence-context-va-n-plus-1]
related: [jpa-entity-states-persist-merge, jpa-dirty-checking-flush-commit]
---

## Short answer

The persistence context is the set of entities an `EntityManager` is managing, usually living exactly as long as one transaction. It acts as the first-level cache: within one context, calling `find` twice with the same id runs a single SELECT and returns the same object (identity map). The second-level cache is shared across `EntityManager`s/transactions, must be enabled explicitly and brings invalidation problems.

## Deep dive

First-level cache:

- Always on, can't be disabled, scoped to one context. It is not a cross-request performance cache.
- Guarantees identity: `em.find(User.class, 1) == em.find(User.class, 1)`.
- Underpins dirty checking: Hibernate keeps a snapshot at load time to compare at flush.
- JPQL queries still hit the database; only `find`/`getReference` by id check the cache first.

`EntityManagerFactory` is heavy (metadata parsing, pool), thread-safe and created once per app. `EntityManager` is not thread-safe because it holds context state. Spring injects a shared proxy into singletons; on each call it looks up the real `EntityManager` bound to the current thread's transaction (via `TransactionSynchronizationManager`), so it's still safe.

Second-level cache (Ehcache, Caffeine, Infinispan via JCache) caches entities by id at the `SessionFactory` level, with an optional query cache. Enable it for read-heavy, rarely changing data (catalogs, configuration) where Hibernate is the only writer. It's a poor fit when other services or raw SQL write the same tables, since the cache goes stale; with many instances you need a distributed cache or accept a TTL.

## Tips & follow-ups

- Follow-up: what about processing 1 million entities in one context? It bloats; `flush()` + `clear()` in batches.
- Senior angle: caching at the service layer (Redis, `@Cacheable` on DTOs) is usually easier to control than 2LC.
- **Common misconception:** the first-level cache speeds up later requests. It's gone when the transaction ends.
