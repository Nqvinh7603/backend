---
title: "How do CascadeType.REMOVE and orphanRemoval differ?"
level: mid
access: pro
order: 320
subtopic: relationships
tags: [cascade, relationships]
posts: [jpa-quan-he-va-persistence-context]
related: [jpa-owning-side-mappedby, jpa-many-to-many-vs-join-entity]
quiz:
  question: "`Order.items` has `CascadeType.ALL` but no `orphanRemoval`. You call `order.getItems().remove(item)` and commit. What happens to the `item` row?"
  options:
    - "Deleted, because `CascadeType.ALL` includes REMOVE"
    - "Deleted together with all the remaining items"
    - "Still there: detaching from the parent deletes only with `orphanRemoval`"
    - "A constraint error because Hibernate also deletes the `order` row"
  answer: 2
  why: "REMOVE deletes children only when the parent itself is deleted. Deleting a child once it leaves the collection is what `orphanRemoval = true` does."
  wrong:
    - "`ALL` does include REMOVE, but REMOVE fires only when the `order` itself is deleted, not when an item leaves the collection."
    - "No delete is cascaded here at all; the remaining items are not touched."
    - "The `order` is not deleted: taking an element out of the collection is not a remove on the parent."
---

## Short answer

**`CascadeType.REMOVE`** deletes children **when the parent is deleted**. **`orphanRemoval = true`** deletes a child **when it is detached from the parent**, even though the parent stays.

```mermaid
flowchart TD
  O["Order with items"] -->|"delete order"| A["both: delete items"]
  O -->|"items.remove(i)"| Q{"orphanRemoval?"}
  Q -->|"yes"| D["DELETE item"]
  Q -->|"no"| U["only unlink"]
```

**3 points to say:**

1. Use `orphanRemoval` only when a child belongs to one parent.
2. With `orphanRemoval`, `clear()` + `addAll()`; never assign a new list.
3. Cascade is Hibernate behaviour, not a database constraint.

## 1. What does each operation do?

Think of an order and its lines: cancel the whole order and the lines go with it (REMOVE); strike one line off the order and that line goes (orphanRemoval).

| Operation | REMOVE | orphanRemoval |
|---|---|---|
| `em.remove(order)` | deletes items | deletes items |
| `order.getItems().remove(i)` | item row stays | DELETE item |
| assign `new ArrayList<>()` | no delete | error "collection was no longer referenced" |

## 2. Why does assigning a new collection fail?

Hibernate tracks **that exact old list**; assign another one and it loses track.

```java
order.getItems().clear();          // do not assign a new list
order.getItems().addAll(newItems);
```

## 3. What are the cascade traps?

- A parent with 10,000 children means 10,000 DELETEs; for big data use a bulk delete or `ON DELETE CASCADE` in the DB.
- Never cascade REMOVE on `@ManyToMany` or from child to parent: deleting one student could delete a shared course.
- `CascadeType.ALL` only fits when children live and die with the parent (order and order lines).

## Follow-up questions

- **When do you use cascade PERSIST?** When saving a parent should save its new children too.
- **What about soft delete?** `@SQLDelete` turns DELETE into an UPDATE of `deleted_at`, which changes the cascade story entirely.
- **Trap:** "Cascade is a database constraint." It only runs inside Hibernate; plain SQL never triggers it.
