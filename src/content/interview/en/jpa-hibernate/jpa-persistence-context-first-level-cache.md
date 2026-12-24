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
  wrong:
    - "The second `find` takes the entity from the persistence context without hitting the DB, and returns the very same object."
    - "The persistence context keeps exactly one instance per id, so there is no second copy."
    - "The first `find` still has to SELECT to load the entity; the second-level cache is optional and plays no part here."
---

## Short answer

The **persistence context** is the set of entities one `EntityManager` manages, living for **one transaction**. It is the **first-level cache**: two `find` calls for one id run one SELECT.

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

1. The first-level cache is always on and is gone when the transaction ends.
2. Only `find` by id reads the cache; JPQL still runs SQL.
3. The second-level cache is shared and must be enabled separately.

## 1. How does the first-level cache work?

Like a notepad for one working session: once you have looked something up you check the notepad, and you throw it away when the session ends.

```java
User a = em.find(User.class, 1L);   // SELECT
User b = em.find(User.class, 1L);   // no SELECT
a == b;                              // true
```

It is also the basis of dirty checking: it keeps a snapshot from load time to compare at flush. JPQL still runs SQL, but an entity already in the context comes back as the old object, not overwritten with fresh data; call `refresh()` if you need it.

## 2. How is the second-level cache different?

| | First-level | Second-level |
|---|---|---|
| Scope | one transaction | the whole application |
| Enabled | always | needs configuration (Ehcache, Caffeine…) |
| Risk | a bloated context | stale data if something else writes the DB |

It only fits data read often, changed rarely, and written only through Hibernate.

## 3. `EntityManager` is not thread-safe; how can it go into a singleton?

Spring injects a **proxy**; on each call the proxy finds the real `EntityManager` bound to the current thread's transaction.

## Follow-up questions

- **Processing 1 million entities in one context?** It bloats; `flush()` + `clear()` per chunk.
- **Where is caching easier to control?** In the service layer: Redis, `@Cacheable` on DTOs.
- **Trap:** "The first-level cache speeds up the next request." It is gone when the transaction ends.
