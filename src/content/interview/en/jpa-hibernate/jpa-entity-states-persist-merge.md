---
title: "What states can a JPA entity be in? How do persist and merge differ?"
level: mid
access: pro
order: 220
subtopic: persistence-context
tags: [entity-lifecycle, persist, merge]
posts: [jpa-persistence-context-va-n-plus-1, orm-va-jpa, jpa-anh-xa-e-learning-va-json]
related: [jpa-persistence-context-first-level-cache, jpa-dirty-checking-flush-commit]
---

## Short answer

Four states: **transient** (just `new`ed), **managed** (tracked by the context), **detached** (was managed, but the context closed or it was `detach`ed/`clear`ed), **removed** (will be DELETEd at flush). **`persist`** makes **the object itself** managed. **`merge`** copies the object's state into **a different managed instance** and returns it; the object you passed stays detached.

## 1. What do state transitions look like?

```java
Order o = new Order();          // transient
em.persist(o);                  // managed, INSERT at flush
em.detach(o);                   // detached
Order m = em.merge(o);          // m managed, o still detached
em.remove(m);                   // removed, DELETE at flush
```

## 2. How do persist and merge differ?

| Criterion | `persist` | `merge` |
|---|---|---|
| Input | A new object | Usually a detached object |
| Result | The same object becomes managed | Returns another, managed instance |
| SQL | INSERT at flush | Usually a SELECT by id first, then copies fields |
| Called on a detached entity | Throws `EntityExistsException`/`PersistentObjectException` | Works |

## 3. Which does Spring Data `save()` use?

It calls `isNew()`: a null id (or null `@Version`) means `persist`, otherwise `merge`. An entity with an **assigned id** (`@EmbeddedId`, pre-generated UUID) is always "not new": every `save` runs an **extra SELECT** before the INSERT.

**Fix**: implement `Persistable<ID>` with an `isNew` flag (`@Transient`, flipped in `@PostLoad`/`@PostPersist`), or add `@Version`.

## 4. How does `findById` differ from `getReferenceById`?

- **`findById`**: SELECTs immediately, returns an `Optional`.
- **`getReferenceById`**: returns an **unloaded proxy**. Good for setting a foreign key without a SELECT:

```java
order.setCustomer(customerRepo.getReferenceById(id));   // no SELECT on customer
```

Touching a proxy field for an id that doesn't exist throws `EntityNotFoundException`.

## Summary

- Four states: transient, managed, detached, removed.
- `persist` makes the object itself managed; `merge` returns a new managed copy.
- `save()` with assigned ids causes extra SELECTs: use `Persistable` or `@Version`.
- `getReferenceById` sets foreign keys without a SELECT.

## Follow-up questions

- **Do you need `save()` after modifying a managed entity?** No, dirty checking handles it.
- **Mapping a request DTO straight onto an entity and calling `merge`?** Avoid it: it can overwrite fields with nulls and skip business checks. Load the entity and change it deliberately.
- **When does an entity become detached?** When the transaction/persistence context closes, or after `clear()`/`detach()`.
- **Trap:** "After `merge(o)`, `o` is managed." You must use the return value.
