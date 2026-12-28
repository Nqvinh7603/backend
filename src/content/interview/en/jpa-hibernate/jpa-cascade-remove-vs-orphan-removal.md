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

`CascadeType.REMOVE` deletes children when the parent is deleted. `orphanRemoval = true` also deletes a child when it is taken out of the parent, even though the parent stays.

```mermaid
flowchart TD
  O["Order with items"] -->|"delete order"| A["both: delete items"]
  O -->|"items.remove(i)"| Q{"orphanRemoval?"}
  Q -->|"yes"| D["DELETE item"]
  Q -->|"no"| U["only unlink"]
```

**3 points to say:**

1. Use `orphanRemoval` only when a child belongs to one parent.
2. To replace the list, `clear()` + `addAll()`; don't assign a new one.
3. Cascade is Hibernate's work; the database doesn't know about it.

## 1. `CascadeType.ALL` doesn't delete a child removed from the list

The code calls `order.getItems().remove(item)` and commits without an error. Look in the database and the item's row is still there, because `items` only has `CascadeType.ALL`. `ALL` does include REMOVE, but REMOVE waits until the `order` itself is deleted.

Add `orphanRemoval = true` and at flush Hibernate sees that the item left the list and sends a `DELETE`. For `em.remove(order)` the two behave the same: the items go too.

## 2. Replace the child list with `clear()` and `addAll()`

An edit form sends back a new list of items, and the natural thing to write is `order.setItems(newItems)`. With `orphanRemoval`, Hibernate throws "collection was no longer referenced", because it is tracking the very list it loaded. Keep that list and replace what is inside:

```java
order.getItems().clear();          // do not assign a new list
order.getItems().addAll(newItems);
```

## 3. Don't put cascade REMOVE on `@ManyToMany`

Put cascade REMOVE on a `@ManyToMany` and deleting one student can take away a course that others are attending. Putting it from child to parent is just as dangerous. `CascadeType.ALL` only fits children that exist only with their parent, such as the lines of an order.

## 4. Use a bulk delete for a parent with many children

For a parent with 10,000 children, Hibernate sends 10,000 `DELETE` statements. At that size use a single bulk delete, or let `ON DELETE CASCADE` in the database handle it.

## Follow-up questions

- **When do you use cascade PERSIST?** When saving a parent should save its new children too.
- **What about soft delete?** `@SQLDelete` turns `DELETE` into an `UPDATE` of `deleted_at`, so `ON DELETE CASCADE` in the database never fires.
- **Trap:** Running `DELETE FROM orders` in plain SQL and expecting cascade to clean up the items. Hibernate isn't involved, so you get a foreign key error or orphaned rows.
