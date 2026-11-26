---
title: "What is dirty checking? How is flush different from commit?"
level: mid
access: free
order: 50
tags: [dirty-checking, flush, transaction]
posts: [jpa-persistence-context-va-n-plus-1, orm-va-jpa-phan-2]
related: [jpa-entity-states-persist-merge, jpa-persistence-context-first-level-cache]
---

## Short answer

Dirty checking: when an entity is loaded, Hibernate keeps a snapshot; at flush it compares every managed entity with its snapshot and generates UPDATEs for the changed ones. That's why modifying a managed entity inside a transaction without calling `save()` still produces an UPDATE. Flush sends pending changes to the database as SQL but stays inside the transaction; only commit makes changes durable and visible to other transactions.

## Deep dive

```java
@Transactional
public void rename(Long id, String name) {
    User u = repo.findById(id).orElseThrow();
    u.setName(name);   // no save call, still UPDATEs at commit
}
```

Automatic flush happens (default `FlushMode.AUTO`):

- Before commit.
- Before a JPQL/native query that might read tables with pending changes, so results are consistent.
- When you call `em.flush()` explicitly.

If you roll back after a flush, all SQL already sent is undone. Constraint violations usually surface at flush time, not at `setXxx`, so stack traces can point elsewhere; call `flush()` early when you need to catch the error in the right place.

Cost: dirty checking compares every managed entity, so a context holding thousands of entities flushes slowly. Ways to reduce it:

- `@Transactional(readOnly = true)`: Spring sets the Hibernate session to `FlushMode.MANUAL` and read-only, skipping snapshots and flushes.
- `@Immutable` on the entity: Hibernate never issues UPDATEs for it (lookup tables, views), in any transaction.
- Projections/DTOs for read-only screens, keeping entities out of the context.

## Tips & follow-ups

- Follow-up: why are there UPDATEs in the log when nobody called save? Someone mutated a managed entity (e.g. formatting data for display).
- Senior angle: distinguish `readOnly` (a hint for the transaction/flush, can route to a replica) from `@Immutable` (a mapping-level guarantee).
- **Common misconception:** `flush()` is a commit. A flush makes nothing visible to other transactions.
