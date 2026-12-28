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

The persistence context is the set of entities one `EntityManager` manages, normally for one transaction. It is the first-level cache: two `find` calls for one id cost one SELECT.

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

## 1. Two `find` calls for one id run one SELECT

```java
User a = em.find(User.class, 1L);   // SELECT
User b = em.find(User.class, 1L);   // no SELECT
a == b;                              // true
```

The first call reads the DB, builds the object and stores it in the context under its id. The second finds id 1 already there and returns that same object. Hibernate also keeps a snapshot of the original values, to work out at flush which fields changed (dirty checking).

## 2. JPQL returns the old object from the persistence context

Say another transaction renames user 1 and commits after your first `find`. You run `select u from User u where u.id = 1`: the SQL brings the new name back, but Hibernate sees user 1 already in the context and returns the old object. When you need the fresh value, call `em.refresh(a)`.

## 3. The second-level cache is shared by the whole application

This one is shared by the whole application and you have to configure it, for example with Ehcache or Caffeine. It suits tables that are read a lot and rarely change. If a script writes straight to the DB, Hibernate doesn't know and keeps serving the old copy. Caching DTOs in the service layer with `@Cacheable` is usually easier to control.

## 4. Spring injects a proxy because `EntityManager` is not thread-safe

`EntityManager` is not thread-safe, so Spring injects a proxy. On each call the proxy looks up the real `EntityManager` bound to the current thread's transaction.

## Follow-up questions

- **What if you process 1 million entities in one transaction?** The context grows until memory runs out. Call `flush()` and `clear()` after each chunk.
- **Do two transactions share objects?** No, each has its own context and its own object for the same id.
- **Trap:** Counting on the first-level cache to speed up the next request gets you nothing, since the previous request's context has been thrown away.
