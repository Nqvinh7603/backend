---
title: "How do CascadeType.REMOVE and orphanRemoval differ?"
level: mid
access: free
order: 320
subtopic: relationships
tags: [cascade, relationships]
posts: [jpa-quan-he-va-persistence-context]
related: [jpa-owning-side-mappedby, jpa-many-to-many-vs-join-entity]
---

## Short answer

Both delete child entities, but in different situations. **`CascadeType.REMOVE`** deletes children **when the parent is deleted**. **`orphanRemoval = true`** deletes a child **when it is detached from its parent**, even though the parent stays. `orphanRemoval` includes REMOVE's behavior and only fits children owned exclusively by the parent.

## 1. What does each operation do?

| Operation | REMOVE | orphanRemoval |
|---|---|---|
| `em.remove(order)` | Deletes the items | Deletes the items |
| `order.getItems().remove(i)` | Only unlinks (or an FK error if `order_id NOT NULL`) | DELETEs the item |
| `order.setItems(new ArrayList<>())` | Deletes nothing | Error "collection was no longer referenced" |

## 2. Why does replacing the collection fail?

With `orphanRemoval`, Hibernate tracks **the original collection instance**. Assigning another one loses track. Fix:

```java
order.getItems().clear();         // don't assign a new list
order.getItems().addAll(newItems);
```

## 3. What traps does cascading have?

- **Row-by-row deletes**: a parent with 10,000 children means 10,000 DELETEs, and each child is loaded first. For large data use a bulk delete, or `ON DELETE CASCADE` in the DB (with `@OnDelete`).
- **Wrong direction**: never cascade REMOVE on `@ManyToMany` or from child to parent (`@ManyToOne`). Deleting one student could delete a shared course.
- **`CascadeType.ALL`** only fits **composition**: children live and die with the parent (order → order items, an aggregate in DDD).

## Summary

- REMOVE: delete children when the parent is deleted.
- orphanRemoval: delete a child when it is detached from the parent.
- With orphanRemoval, `clear()` + `addAll()`; don't assign a new collection.
- No cascade REMOVE on ManyToMany or from child to parent.

## Follow-up questions

- **When is cascade PERSIST useful?** Saving an aggregate root together with its new children.
- **What about soft delete?** `deleted_at` with `@SQLDelete` + `@SQLRestriction` turns DELETE into UPDATE, which changes the cascade problem entirely.
- **Fastest way to delete a parent with thousands of children?** One bulk delete of the children by `order_id`, then the parent; or an FK with `ON DELETE CASCADE`.
- **Trap:** "Cascade is a database constraint." It is only Hibernate behavior in memory; plain SQL never triggers it.
