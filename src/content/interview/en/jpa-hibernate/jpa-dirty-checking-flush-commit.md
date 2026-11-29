---
title: "What is dirty checking? How is flush different from commit?"
level: mid
access: free
order: 230
subtopic: persistence-context
tags: [dirty-checking, flush, transaction]
posts: [jpa-persistence-context-va-n-plus-1, orm-va-jpa-phan-2]
related: [jpa-entity-states-persist-merge, jpa-persistence-context-first-level-cache]
---

## Short answer

**Dirty checking**: when an entity is loaded, Hibernate keeps a **snapshot**; at flush time it compares each managed entity with its snapshot and **generates UPDATEs** for the changed ones, no `save()` needed. **Flush** pushes pending changes to the DB as SQL **while still inside the transaction**; **commit** makes them durable and visible to other transactions.

## 1. What does dirty checking look like?

```java
@Transactional
public void rename(Long id, String name) {
    User u = repo.findById(id).orElseThrow();
    u.setName(name);   // no save call: still an UPDATE at commit
}
```

## 2. When does flush happen automatically?

With `FlushMode.AUTO` (the default):

- **Before commit**.
- **Before a JPQL/native query** that may read tables with pending changes, so results are consistent.
- When you call **`em.flush()`**.

## 3. How does flush differ from commit?

| Criterion | Flush | Commit |
|---|---|---|
| Sends SQL to the DB | Yes | Yes (flushing first if needed) |
| Visible to other transactions | No | Yes |
| Can be rolled back | Yes, all sent SQL is undone | No |

Constraint errors usually blow up **at flush**, not at `setXxx`, so the stack trace may point elsewhere. Call `flush()` early when you need to catch the error in the right place.

## 4. A big context makes flush slow: how do you reduce it?

Dirty checking compares **every** managed entity. To reduce the cost:

- **`@Transactional(readOnly = true)`**: Spring sets the session to `FlushMode.MANUAL` and read-only, keeping no snapshots and not flushing.
- **`@Immutable`** on an entity: never generates UPDATEs (lookup tables, views), in every transaction.
- **DTO projections** for read-only screens, keeping entities out of the context.

## Summary

- A modified managed entity is UPDATEd automatically at flush.
- Flush sends SQL but doesn't commit.
- Flush runs before commit and before related queries.
- Read-heavy work: `readOnly`, `@Immutable`, projections.

## Follow-up questions

- **UPDATEs in the log without calling save?** The code modified a managed entity by mistake, for example to format display data.
- **`readOnly` vs `@Immutable`?** `readOnly` is a hint for the transaction and flushing (and can route to a replica); `@Immutable` is a mapping-level rule.
- **Does modifying a detached entity cause an UPDATE?** No; you need `merge()` or to reload it inside a transaction.
- **Trap:** "`flush()` is a commit." A flush doesn't make anything visible to other transactions.
