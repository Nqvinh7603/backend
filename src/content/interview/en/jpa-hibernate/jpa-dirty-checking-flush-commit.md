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

**Dirty checking**: Hibernate snapshots an entity at load, compares at flush and **generates the UPDATE itself**. **Flush** sends SQL but stays inside the transaction; **commit** makes it final.

```mermaid
flowchart TD
  L["load: snapshot the entity"] --> M["setter changes a field"]
  M --> F["flush: compare<br/>send UPDATE"]
  F --> C["commit: final<br/>other tx can see"]
```

**3 points to say:**

1. A managed entity you change is updated automatically.
2. Flush is not commit: after a flush you can still roll back.
3. Read-only work uses `readOnly` to stay light.

## 1. What does dirty checking look like?

Like a teacher who photographs each exam when handing it out and compares at collection time to spot the edits.

```java
@Transactional
public void rename(Long id, String name) {
    User u = repo.findById(id).orElseThrow();
    u.setName(name);   // no save call: still an UPDATE at commit
}
```

## 2. How is flush different from commit?

| | Flush | Commit |
|---|---|---|
| Sends SQL to the DB | Yes | Yes |
| Other transactions see it | No | Yes |
| Can still roll back | Yes | No |

Flush runs automatically **before commit** and **before a query** that reads tables with pending changes. Constraint errors usually blow up at flush, not at the setter.

## 3. How do you keep heavy reads light?

- `@Transactional(readOnly = true)`: no snapshots, no flush.
- `@Immutable` on read-only entities (lookup tables).
- Return DTO projections instead of entities.

## Follow-up questions

- **Logs show an UPDATE without a save call?** Code changed a managed entity by mistake, for example to format display data.
- **Does changing a detached entity cause an UPDATE?** No; call `merge()` or reload it inside a transaction.
- **Trap:** "`flush()` is commit." Flush does not make data visible to other transactions.
