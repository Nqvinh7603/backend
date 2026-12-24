---
title: "What is the owning side of a JPA relationship, and what is mappedBy for?"
level: junior
access: pro
order: 310
subtopic: relationships
tags: [relationships, mappedby, foreign-key]
posts: [jpa-quan-he-va-persistence-context]
related: [jpa-cascade-remove-vs-orphan-removal, jpa-many-to-many-vs-join-entity, jpa-fetch-type-lazy-vs-eager]
quiz:
  question: "`Order.items` is the `mappedBy` side, `OrderItem.order` the `@ManyToOne`, column nullable. You only call `order.getItems().add(item)` and save (with cascade). What is the item's `order_id`?"
  options:
    - "The order's id, because Hibernate syncs both sides"
    - "An error, because `mappedBy` forbids adding to the collection"
    - "Hibernate runs an extra UPDATE to fill in `order_id`"
    - "`null`, because on write Hibernate reads only the owning `item.order`"
  answer: 3
  why: "Hibernate ignores the inverse side when writing; only `item.order` decides the foreign key. Use a helper method that sets both sides."
  wrong:
    - "Hibernate does not sync the two sides. Your code must call `item.setOrder(order)`, usually through a helper method."
    - "Adding to a `mappedBy` collection is perfectly legal and raises nothing; it just does not decide the foreign key."
    - "The extra UPDATE appears only when the collection owns the link (`@OneToMany` with `@JoinColumn`). A `mappedBy` side is ignored on write."
---

## Short answer

The side holding the foreign key is the **owning side** (usually `@ManyToOne`); **only that side is written to the DB**. **`mappedBy`** marks the other side.

```mermaid
flowchart TD
  O["Order<br/>@OneToMany mappedBy"] -->|"ignored when writing"| T["order_item table<br/>order_id column"]
  I["OrderItem<br/>@ManyToOne"] -->|"writes the foreign key"| T
```

**3 points to say:**

1. The foreign key is in the "many" table; that side owns it.
2. `mappedBy` goes on the side without the foreign key.
3. Write a helper method that sets both sides.

## 1. How do you map both directions?

Like an item slip that carries the order number: only the number on the slip (owning) is real; the list on the order is just for convenience.

```java
@Entity class Order {
    @OneToMany(mappedBy = "order", cascade = CascadeType.ALL)
    private List<OrderItem> items = new ArrayList<>();
    public void addItem(OrderItem i) { items.add(i); i.setOrder(this); }   // set both sides
}
```

## 2. What if you forget the owning side?

```java
order.getItems().add(item);   // only changes the mappedBy side
// no item.setOrder(order) → order_id = null
```

Hibernate ignores the `mappedBy` side when writing, so the foreign key becomes `null`.

## 3. Where does the foreign key go for each relation type?

| Annotation | Example | Foreign key |
|---|---|---|
| `@OneToOne` | User ↔ Profile | dependent table, with `UNIQUE` |
| `@ManyToOne` / `@OneToMany` | Order → OrderItem | the "many" table |
| `@ManyToMany` | Student ↔ Course | a join table |

## Follow-up questions

- **What is wrong with a one-way `@OneToMany`?** It creates an extra join table or extra UPDATEs; two-way with `@ManyToOne` owning is cleanest.
- **What does `mappedBy` point to?** The field name on the other entity, not a column name.
- **Trap:** "`mappedBy` goes on the side with the foreign key." The opposite: it goes on the side without it.
