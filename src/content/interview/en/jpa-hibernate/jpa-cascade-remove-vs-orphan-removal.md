---
title: "How do CascadeType.REMOVE and orphanRemoval differ?"
level: mid
access: free
order: 70
tags: [cascade, relationships]
posts: [jpa-quan-he-va-persistence-context]
related: [jpa-owning-side-mappedby, jpa-many-to-many-vs-join-entity]
---

## Short answer

Both delete child entities, but in different situations. `CascadeType.REMOVE` deletes children when the parent is deleted (`em.remove(order)`). `orphanRemoval = true` deletes a child when it is detached from its parent (`order.getItems().remove(item)` or set to null), even if the parent remains. `orphanRemoval` includes REMOVE's behaviour and only suits children exclusively owned by one parent.

## Deep dive

| Operation | REMOVE | orphanRemoval |
|---|---|---|
| `em.remove(order)` | Deletes items | Deletes items |
| `order.getItems().remove(i)` | Only unlinks (or FK error if `order_id NOT NULL`) | DELETEs the item |
| `order.setItems(new ArrayList<>())` | Nothing deleted | Error "collection was no longer referenced" |

Replacing the collection instance under `orphanRemoval` fails because Hibernate tracks the original collection; `clear()` then `addAll()` instead.

Cascade pitfalls:

- Cascade REMOVE deletes row by row: a parent with 10,000 children means 10,000 DELETEs, each child loaded first. For large data use a bulk delete or database `ON DELETE CASCADE` (with `@OnDelete`).
- Never cascade REMOVE on `@ManyToMany` or from child to parent (`@ManyToOne`): deleting one student could delete a shared course.
- `CascadeType.ALL` only fits composition, where the child's lifecycle is bound to the parent (order → order items, a DDD aggregate).

## Tips & follow-ups

- Follow-up: when do you use cascade PERSIST? When saving an aggregate root should save its new children too.
- Senior angle: soft delete (`deleted_at`, `@SQLDelete` + `@SQLRestriction`) changes the cascade picture entirely.
- **Common misconception:** cascade is a database constraint. It's Hibernate in-memory behaviour; plain SQL never triggers it.
