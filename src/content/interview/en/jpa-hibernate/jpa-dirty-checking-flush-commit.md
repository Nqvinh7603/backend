---
title: "What is dirty checking? How is flush different from commit?"
level: mid
access: pro
order: 230
subtopic: persistence-context
tags: [dirty-checking, flush, transaction]
posts: [jpa-persistence-context-va-n-plus-1, orm-va-jpa-phan-2]
related: [jpa-entity-states-persist-merge, jpa-persistence-context-first-level-cache]
quiz:
  question: "Inside a `@Transactional` method you `findById` a `User`, call `setName(...)`, and never call `save()`. What happens at commit?"
  options:
    - "Hibernate generates an UPDATE at flush because the entity is managed"
    - "Nothing; without `save()` the change is discarded"
    - "An error, because you changed the entity without calling `merge()`"
    - "The UPDATE already ran when the setter was called, before commit"
  answer: 0
  why: "A managed entity is compared with its snapshot at flush (before commit) and Hibernate generates the UPDATE. The setter only changes the object in memory; SQL goes out at flush, not at set."
  wrong:
    - "An entity from `findById` inside a transaction is already managed, so changes are detected without `save()`."
    - "`merge()` is for detached entities. This one is managed, so changing it directly is valid."
    - "The setter only changes the object in memory; SQL is sent at flush, usually right before commit."
---

## Short answer

Dirty checking: at flush, Hibernate compares an entity with the snapshot taken at load and generates the `UPDATE` itself. Flush sends SQL inside the transaction; commit makes it final.

```mermaid
flowchart TD
  L["load: snapshot the entity"] --> M["setter changes a field"]
  M --> F["flush: compare<br/>send UPDATE"]
  F --> C["commit: final<br/>other tx can see"]
```

**3 points to say:**

1. A managed entity you change is updated automatically.
2. After a flush you can still roll back; after a commit you can't.
3. For read-only work use `readOnly` to stay light.

## 1. Hibernate generates the `UPDATE` without `save()`

Turn on SQL logging and call `rename`: you see a `SELECT`, then an `UPDATE`, though the code never calls `save()`. When `findById` runs, Hibernate also keeps a snapshot of the values it read. `setName` only changes the object in memory. At flush Hibernate compares the two, sees that `name` differs and generates the `UPDATE`.

```java
@Transactional
public void rename(Long id, String name) {
    User u = repo.findById(id).orElseThrow();
    u.setName(name);   // no save call: still an UPDATE at commit
}
```

## 2. Flush sends the SQL, commit makes it permanent

Flush sends the SQL to the database while the transaction stays open. Another request reading that user still gets the old name, and if later code throws an exception everything is rolled back. After commit others see the new name, and it can no longer be rolled back.

You rarely need to call `flush()`. Hibernate flushes before commit, and before a query on a table with pending changes, so the result isn't stale. That is why a unique violation tends to show up at a query or at the end of the method, far from the setter that caused it.

## 3. Skip dirty checking with `readOnly` for reads

If a display-only page loads 1,000 entities, Hibernate keeps 1,000 snapshots and compares each one. `@Transactional(readOnly = true)` skips both jobs. When you need only a few columns, a DTO projection is lighter still. For a lookup table that never changes, put `@Immutable` on the entity.

## Follow-up questions

- **Does changing a detached entity cause an UPDATE?** No; call `merge()` or reload it inside a transaction.
- **Is the data safe once `flush()` returns?** Not yet; if the transaction rolls back, it is all gone.
- **Trap:** Calling `u.setName(u.getName().toUpperCase())` just for display, inside a transaction. The uppercase name is written straight to the database.
