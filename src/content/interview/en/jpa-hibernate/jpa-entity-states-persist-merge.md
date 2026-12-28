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

An entity is in one of four states: transient (just created), managed (tracked by Hibernate), detached (left the session) or removed (waiting for DELETE). `persist` makes that very object managed; `merge` returns a different managed copy.

```mermaid
flowchart TD
  T["transient<br/>just new"] -->|"persist"| M["managed"]
  M -->|"session closed, clear"| D["detached"]
  D -->|"merge returns a copy"| M
  M -->|"remove"| R["removed<br/>DELETE at flush"]
```

**3 points to say:**

1. After `merge(o)`, use the returned value.
2. `save()`: null id means persist, otherwise merge.
3. `getReferenceById` sets a foreign key without a SELECT.

## 1. Entity states through `persist`, `detach` and `merge`

`new Order()` only creates a Java object; Hibernate knows nothing about it. After `persist` it is tracked, and any field you change goes to the DB at the next flush.

```java
Order o = new Order();     // transient
em.persist(o);             // managed
em.flush();                // INSERT
em.detach(o);              // detached
Order m = em.merge(o);     // m managed, o still detached
```

By the last line there are two objects for the same order. Hibernate SELECTs the row into `m`, copies the fields over from `o` and returns `m`. Call `o.setNote("deliver in the morning")` now and no UPDATE runs, because `o` is still detached and Hibernate is not tracking it. Call it on `m`.

## 2. A pre-assigned UUID costs `save()` an extra SELECT

Spring Data's `save()` guesses from the id: null means new, anything else means existing. If you assign a UUID yourself before saving, the guess is wrong. It calls `merge`, which spends a SELECT finding out that the row isn't there.

There are two fixes: add a `@Version Long version` field (null means new), or have the entity implement `Persistable` and answer `isNew()` itself.

## 3. Set a foreign key with `getReferenceById`, no SELECT

Writing `customer_id` only takes the id. `findById` would SELECT the whole customer row, while `getReferenceById` hands back a proxy that holds just the id:

```java
order.setCustomer(customerRepo.getReferenceById(id));   // no SELECT on customer
```

The catch is that a made-up id only fails at INSERT time, on the foreign key constraint. When you need to check that the customer exists, use `findById`.

## Follow-up questions

- **Does changing a managed entity need `save()`?** No, dirty checking saves it at flush.
- **Can you map a request DTO straight onto an entity and `merge` it?** Better avoid it. Any field the client left out is null and overwrites what was stored.
- **Trap:** Calling `merge(o)` and then going on to edit `o` loses the change, with no error to tell you.
