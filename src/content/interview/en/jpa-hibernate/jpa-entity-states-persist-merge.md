---
title: "What states can a JPA entity be in? How do persist and merge differ?"
level: mid
access: pro
order: 40
tags: [entity-lifecycle, persist, merge]
posts: [jpa-persistence-context-va-n-plus-1, orm-va-jpa, jpa-anh-xa-e-learning-va-json]
related: [jpa-persistence-context-first-level-cache, jpa-dirty-checking-flush-commit]
---

## Short answer

Four states: transient/new (just `new`-ed, not attached), managed (tracked by the context), detached (was managed but the context closed or `detach`/`clear` was called), removed (`remove`d, deleted at flush). `persist` makes that very new object managed. `merge` copies the state of an object (usually detached) onto a managed instance and returns that instance; the argument stays detached.

## Deep dive

```java
Order o = new Order();          // transient
em.persist(o);                  // managed, INSERT at flush
em.detach(o);                   // detached
Order m = em.merge(o);          // m is managed, o still detached
em.remove(m);                   // removed
```

`merge` must know whether the row exists, so it usually SELECTs by id first and then copies fields. `persist` on a detached entity throws `EntityExistsException`/`PersistentObjectException`.

Spring Data `save()` calls `isNew()`: if the id is null (or `@Version` is null) it calls `persist`, otherwise `merge`. So entities with assigned ids, such as `@EmbeddedId` or pre-generated UUIDs, always look "not new": each `save` runs an extra SELECT before the INSERT. Fix it by implementing `Persistable<ID>` with an `isNew` flag (`@Transient`, flipped in `@PostLoad`/`@PostPersist`), or by adding `@Version`.

`findById` runs a SELECT immediately and returns an `Optional`. `getReferenceById` returns an unloaded proxy; handy when you only need to set a foreign key (`order.setCustomer(repo.getReferenceById(id))`) without a SELECT. Touching the proxy's fields when the id doesn't exist throws `EntityNotFoundException`.

## Tips & follow-ups

- Follow-up: must you call `save()` after modifying a managed entity? No, dirty checking handles it.
- Senior angle: avoid `merge` on objects built from requests (DTO mapped straight onto an entity) — it can overwrite fields with null and bypass business checks; load the entity and change it deliberately.
- **Common misconception:** after `merge(o)`, `o` is managed. You must use the returned value.
