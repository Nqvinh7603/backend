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
  wrong:
    - "`merge` copies state into another managed instance and returns it. Making the object itself managed is what `persist` does."
    - "`flush()` only sends changes of managed entities. `o` is still detached, so no number of flushes will see it."
    - "Changing a detached object raises no error; Hibernate simply does not track it, so the change is ignored."
---

## Short answer

An entity has four states: **transient** (just created), **managed** (tracked), **detached** (left the session), **removed**. **`persist`** makes **that very object** managed; **`merge`** returns **another managed copy**, and the object you passed stays detached.

```mermaid
flowchart TD
  T["transient<br/>just new"] -->|"persist"| M["managed"]
  M -->|"session closed, clear"| D["detached"]
  D -->|"merge returns a copy"| M
  M -->|"remove"| R["removed<br/>DELETE at flush"]
```

**3 points to say:**

1. After `merge(o)`, use the returned value.
2. Spring Data `save()`: null id means persist, otherwise merge.
3. `getReferenceById` sets a foreign key without a SELECT.

## 1. What do the state changes look like?

Like hotel guests: not checked in yet (transient), staying and watched by reception (managed), checked out (detached).

```java
Order o = new Order();     // transient
em.persist(o);             // managed
em.detach(o);              // detached
Order m = em.merge(o);     // m managed, o still detached
```

## 2. How do `persist` and `merge` differ?

| | `persist` | `merge` |
|---|---|---|
| Input | a new object | usually a detached object |
| Result | that object becomes managed | another managed copy |
| SQL | INSERT at flush | usually a SELECT first, then copies fields |

A pre-assigned id (a UUID made upfront) makes `save()` think the entity is old, so it runs an **extra SELECT**; fix it with `Persistable` or `@Version`.

## 3. How does `findById` differ from `getReferenceById`?

- `findById`: SELECTs right away, returns `Optional`.
- `getReferenceById`: returns an unloaded **proxy**, enough to set a foreign key.

```java
order.setCustomer(customerRepo.getReferenceById(id));   // no SELECT on customer
```

## Follow-up questions

- **Does changing a managed entity need `save()`?** No, dirty checking saves it.
- **Map a request DTO straight onto an entity and `merge`?** Avoid it: you may overwrite fields with null and skip business checks.
- **Trap:** "After `merge(o)`, `o` is managed." You must use the returned value.
