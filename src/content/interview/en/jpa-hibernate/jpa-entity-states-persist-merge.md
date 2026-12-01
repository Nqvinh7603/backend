---
title: "What states can a JPA entity be in? How do persist and merge differ?"
level: mid
access: pro
order: 220
subtopic: persistence-context
tags: [entity-lifecycle, persist, merge]
posts: [jpa-persistence-context-va-n-plus-1, orm-va-jpa, jpa-anh-xa-e-learning-va-json]
related: [jpa-persistence-context-first-level-cache, jpa-dirty-checking-flush-commit]
quiz:
  question: "`Order o` is detached. In a transaction you call `em.merge(o)` and then `o.setNote(...)`. Does the new note reach the DB?"
  options:
    - "Yes, because `merge` makes `o` itself managed"
    - "Yes, but only if you also call `flush()`"
    - "An error, because you changed a detached entity in a transaction"
    - "No: `o` stays detached; change the instance `merge` returns"
  answer: 3
  why: "`merge` copies the data into a different managed instance and returns it; `o` stays detached, so dirty checking ignores it. `persist` is what makes the object itself managed."
---

## Short answer

An entity has four states: **transient**, **managed**, **detached**, **removed**. **`persist`** makes **the object itself** managed; **`merge`** copies its data into **a different managed instance** and returns that, while the argument stays detached.

```mermaid
flowchart TD
  T["transient<br/>just new"] -->|"persist"| M["managed<br/>tracked by context"]
  M -->|"detach, clear, context closed"| D["detached"]
  D -->|"merge returns a copy"| M
  M -->|"remove"| R["removed<br/>DELETE on flush"]
```

**3 points to say:**

1. After **`merge(o)`**, use the **returned value**; `o` is still detached.
2. Spring Data **`save()`**: null id → `persist`, otherwise `merge`; an assigned id causes an **extra SELECT**, fix it with `Persistable` or `@Version`.
3. **`getReferenceById`** returns a proxy to set a foreign key **without a SELECT**; `findById` selects immediately.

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

## Follow-up questions

- **Do you need `save()` after modifying a managed entity?** No, dirty checking handles it.
- **Mapping a request DTO straight onto an entity and calling `merge`?** Avoid it: it can overwrite fields with nulls and skip business checks. Load the entity and change it deliberately.
- **When does an entity become detached?** When the transaction/persistence context closes, or after `clear()`/`detach()`.
- **Trap:** "After `merge(o)`, `o` is managed." You must use the return value.
