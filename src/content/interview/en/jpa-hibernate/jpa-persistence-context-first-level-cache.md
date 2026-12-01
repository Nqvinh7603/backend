---
title: "What are the JPA persistence context and first-level cache? How do they differ from the second-level cache?"
level: junior
access: pro
order: 210
subtopic: persistence-context
tags: [persistence-context, cache, entitymanager]
posts: [jpa-persistence-context-va-n-plus-1]
related: [jpa-entity-states-persist-merge, jpa-dirty-checking-flush-commit]
quiz:
  question: "In one transaction you call `em.find(User.class, 1L)` twice. How many SELECTs run, and how do the two results relate?"
  options:
    - "One SELECT; both calls return the same object (`==` is true)"
    - "Two SELECTs, returning two different objects"
    - "One SELECT, but two separate copies are returned"
    - "No SELECT unless the second-level cache is enabled"
  answer: 0
  why: "The persistence context is an always-on first-level cache: the second `find` by id is served from it and returns the same object. No second-level cache is needed for this."
---

## Short answer

The **persistence context** is the set of entities one `EntityManager` manages, living for **one transaction**. It is the **first-level cache**: two `find` calls for the same id run one SELECT and return **the same object**. The **second-level cache** is shared across transactions and must be enabled separately.

```mermaid
sequenceDiagram
  participant A as Code
  participant P as Persistence context
  participant D as DB
  A->>P: find User 1
  P->>D: SELECT
  A->>P: find User 1 again
  P-->>A: same object, no SELECT
```

**3 points to say:**

1. The first-level cache is **always on** and gone when the **transaction ends**; only `find`/`getReference` by id hit it, **JPQL still runs SQL**.
2. `EntityManager` is **not thread-safe**, but Spring injects a transaction-bound **proxy**, so it is safe in a singleton.
3. The **second-level cache** is shared across the `SessionFactory`, needs configuration, and goes **stale** when something else writes.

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

## Follow-up questions

- **Processing 1 million entities in one context?** The context bloats; `flush()` + `clear()` per batch.
- **Caching that's easier to control than 2LC?** At the service layer: Redis, `@Cacheable` on DTOs.
- **Is there a query cache?** Yes, optional within 2LC, but it's invalidated whenever a related table changes.
- **Trap:** "The first-level cache speeds up later requests." It's gone when the transaction ends.
